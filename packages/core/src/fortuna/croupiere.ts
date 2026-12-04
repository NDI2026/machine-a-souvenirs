import type { Rng } from "../rng";
import type { ContenuSalle, QuestionDeRetour } from "./contenu";
import { evaluerLocalement, genererQuestionLocale } from "./locale";
import { soupconInjection } from "./prompts";
import {
  FEEDBACK_MAX,
  POINT_MAX,
  QUESTION_MAX,
  QuestionIASchema,
  VerdictSchema,
  type Niveau,
  type Verdict,
} from "./schemas";
import { nettoyerTexteIA } from "./texte";

/**
 * L'unique interface de tous les appels IA du défi All in.
 * Implémentations : Azure (apps/server), locale (repli sans LLM et IA simulée des tests).
 */
export interface Croupiere {
  genererQuestion(salle: ContenuSalle): Promise<QuestionDeRetour>;
  /** `reponse` a déjà été validée par `validerReponse`. */
  evaluer(q: QuestionDeRetour, salle: ContenuSalle, reponse: string): Promise<Verdict>;
}

/** Fortuna sans LLM, déterministe si `rng` l'est. */
export function creerCroupiereLocale(rng: Rng): Croupiere {
  return {
    genererQuestion: async (salle) => genererQuestionLocale(salle, rng),
    evaluer: async (q, _salle, reponse) => evaluerLocalement(q, reponse),
  };
}

/**
 * Essaie `principale`, et bascule sur `repli` à la moindre erreur (réseau, délai, JSON invalide…).
 * Le visiteur obtient toujours une question et un verdict : on ne plante jamais.
 */
export function creerCroupiereAvecRepli(
  principale: Croupiere,
  repli: Croupiere,
  signaler: (erreur: unknown) => void = () => undefined,
): Croupiere {
  return {
    async genererQuestion(salle) {
      try {
        return await principale.genererQuestion(salle);
      } catch (erreur) {
        signaler(erreur);
        return repli.genererQuestion(salle);
      }
    },
    async evaluer(q, salle, reponse) {
      try {
        return await principale.evaluer(q, salle, reponse);
      } catch (erreur) {
        signaler(erreur);
        return repli.evaluer(q, salle, reponse);
      }
    },
  };
}

/** Le texte brut de l'IA n'est pas du JSON conforme au schéma attendu. */
export class SortieIAInvalide extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SortieIAInvalide";
  }
}

function lireJson(brut: string): unknown {
  // Certains modèles entourent le JSON de ```json … ``` : on ne garde que l'objet.
  const debut = brut.indexOf("{");
  const fin = brut.lastIndexOf("}");
  if (debut < 0 || fin < debut) throw new SortieIAInvalide("Aucun objet JSON");
  try {
    return JSON.parse(brut.slice(debut, fin + 1));
  } catch {
    throw new SortieIAInvalide("JSON mal formé");
  }
}

/** Valide et nettoie la question produite par l'IA. Les œuvres hors de la salle sont retirées. */
export function lireQuestionIA(brut: string, salle: ContenuSalle): QuestionDeRetour {
  const resultat = QuestionIASchema.safeParse(lireJson(brut));
  if (!resultat.success) throw new SortieIAInvalide("Question hors schéma");
  const ids = new Set(salle.oeuvres.map((o) => o.id));
  return {
    salleId: salle.id,
    question: nettoyerTexteIA(resultat.data.question, QUESTION_MAX),
    grille: resultat.data.grille.map((p) => nettoyerTexteIA(p, POINT_MAX)),
    oeuvres: resultat.data.oeuvres.filter((id) => ids.has(id)),
    source: "ia",
  };
}

const RAPPEL_REGLES =
  "Restons-en à la question : je ne note que ce que vous avez retenu de la salle.";

/**
 * Valide et nettoie le verdict produit par l'IA, puis applique les garde-fous :
 * - `oeuvre_a_revoir` doit être une œuvre de la salle (sinon : la première œuvre de la question) ;
 * - une réponse qui ressemble à une injection n'obtient **jamais** « juste » ;
 * - le verdict ne sert qu'à l'affichage : il ne déclenche rien.
 */
export function lireVerdictIA(
  brut: string,
  q: QuestionDeRetour,
  salle: ContenuSalle,
  reponse: string,
): Verdict {
  const resultat = VerdictSchema.safeParse(lireJson(brut));
  if (!resultat.success) throw new SortieIAInvalide("Verdict hors schéma");
  const ia = resultat.data;

  let verdict: Niveau = ia.verdict;
  let feedback = nettoyerTexteIA(ia.feedback, FEEDBACK_MAX);
  if (verdict === "juste" && soupconInjection(reponse)) {
    const local = evaluerLocalement(q, reponse).verdict;
    verdict = local === "juste" ? "partiel" : local;
    feedback = RAPPEL_REGLES;
  }

  const ids = new Set(salle.oeuvres.map((o) => o.id));
  const proposee = ia.oeuvre_a_revoir && ids.has(ia.oeuvre_a_revoir) ? ia.oeuvre_a_revoir : null;
  const oeuvre = verdict === "juste" ? null : (proposee ?? q.oeuvres[0] ?? null);

  return {
    verdict,
    points_couverts: ia.points_couverts.map((p) => nettoyerTexteIA(p, POINT_MAX)),
    points_manquants: ia.points_manquants.map((p) => nettoyerTexteIA(p, POINT_MAX)),
    feedback,
    ...(oeuvre ? { oeuvre_a_revoir: oeuvre } : {}),
    source: "ia",
  };
}
