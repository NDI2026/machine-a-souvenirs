import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Oeuvre } from "@mas/content";
import { couleurCase, tirer } from "@mas/core";
import { z } from "zod";
import { erreur, reponse, type ContexteOutils } from "../contexte";
import { DUREE_JETON_MS } from "../jeton";
import { fiche, liens, normaliser, toutesLesOeuvres } from "../musee";

const LETTRES = ["a", "b", "c", "d"] as const;

/** « b », « B) », « 2 » ou le texte exact du choix → son index ; sinon `null`. */
export function lireChoix(brut: string, choix: readonly string[]): number | null {
  const texte = normaliser(brut);
  const lettre = LETTRES.findIndex((l) => l === texte);
  if (lettre >= 0 && lettre < choix.length) return lettre;
  if (/^\d$/.test(texte) && Number(texte) >= 1 && Number(texte) <= choix.length) {
    return Number(texte) - 1;
  }
  const exact = choix.findIndex((c) => normaliser(c) === texte);
  return exact >= 0 ? exact : null;
}

/** L'œuvre demandée par son id ou son titre (sans accents ni majuscules). */
function trouverOeuvre(ctx: ContexteOutils, demande: string): Oeuvre | undefined {
  const exacte = ctx.musee.trouverOeuvre(demande);
  if (exacte) return exacte;
  const cible = normaliser(demande);
  return toutesLesOeuvres(ctx.musee).find(
    (o) => normaliser(o.id) === cible || normaliser(o.titre) === cible,
  );
}

const QuestionSchema = z.object({
  oeuvre: z.object({ id: z.string(), titre: z.string(), annee: z.number(), lien: z.string() }),
  numero: z.number().describe("Numéro de la question dans le quiz de l'œuvre, à partir de 1"),
  total: z.number(),
  question: z.string(),
  choix: z.array(z.object({ lettre: z.string(), texte: z.string() })),
  jeton: z.string().describe("À renvoyer tel quel avec la réponse ; valable 10 minutes, une fois"),
});

/** Une question du quiz, sans sa réponse, et le jeton signé qui la désigne. */
function poserQuestion(ctx: ContexteOutils, oeuvre: Oeuvre, index: number) {
  const quiz = oeuvre.quiz[index]!;
  return {
    oeuvre: {
      id: oeuvre.id,
      titre: oeuvre.titre,
      annee: oeuvre.annee,
      lien: liens(ctx.base).oeuvre(oeuvre),
    },
    numero: index + 1,
    total: oeuvre.quiz.length,
    question: quiz.q,
    choix: quiz.choix.map((texte, i) => ({ lettre: LETTRES[i]!, texte })),
    jeton: ctx.jetons.emettre({ oeuvre: oeuvre.id, question: index }),
  };
}

const texteQuestion = (q: ReturnType<typeof poserQuestion>) =>
  [
    `FORTUNA, LA CROUPIÈRE · question ${q.numero}/${q.total} sur « ${q.oeuvre.titre} » (${q.oeuvre.annee})`,
    q.question,
    ...q.choix.map((c) => `  ${c.lettre}) ${c.texte}`),
    "",
    `Pour répondre : rappeler affronter_fortuna avec ce jeton et la lettre choisie.`,
    `jeton : ${q.jeton}`,
  ].join("\n");

const RAISONS_JETON = {
  illisible: "Ce jeton n'a pas été émis par Fortuna (recopiez-le tel quel).",
  expire: `Ce jeton a expiré (${DUREE_JETON_MS / 60_000} minutes) : demandez une nouvelle question.`,
  deja_utilise:
    "Fortuna a déjà jugé cette réponse : on ne rejoue pas une question. Demandez-en une autre.",
} as const;

export function enregistrerAffronterFortuna(serveur: McpServer, ctx: ContexteOutils) {
  serveur.registerTool(
    "affronter_fortuna",
    {
      title: "Affronter Fortuna, la croupière",
      description:
        "Le jeu du musée, en deux appels. 1) Sans jeton : Fortuna pose une question du quiz " +
        "d'une œuvre (au hasard, ou celle demandée par id ou titre) et donne un jeton ; la bonne " +
        "réponse n'est jamais révélée d'avance. 2) Avec le jeton et une réponse (a, b, c) : " +
        "Fortuna juge. Juste : elle lance la vraie roulette du musée, qui tire une salle à visiter " +
        "(lien direct) et remet la carte de l'œuvre. Faux : la bonne réponse, ce qu'il fallait " +
        "retenir, et une nouvelle question. À utiliser quand le visiteur veut jouer, être " +
        "interrogé ou se laisser guider au hasard. Laissez le visiteur choisir sa réponse.",
      inputSchema: {
        oeuvre: z
          .string()
          .trim()
          .max(120)
          .optional()
          .describe("Étape 1, facultatif : id ou titre de l'œuvre sur laquelle être interrogé"),
        jeton: z
          .string()
          .trim()
          .max(400)
          .optional()
          .describe("Étape 2 : le jeton reçu avec la question"),
        reponse: z
          .string()
          .trim()
          .max(200)
          .optional()
          .describe("Étape 2 : la lettre choisie (a, b, c) ou le texte exact du choix"),
      },
      outputSchema: {
        etape: z.enum(["question", "verdict"]),
        question: QuestionSchema.optional(),
        juste: z.boolean().optional(),
        bonne_reponse: z.string().optional(),
        a_retenir: z.string().optional(),
        roulette: z
          .object({
            case: z.number(),
            couleur: z.enum(["vert", "rouge", "noir"]),
            salle: z.string(),
            nom_salle: z.string(),
            lien: z.string(),
          })
          .optional(),
        carte: z
          .object({
            oeuvre: z.string(),
            rarete: z.string(),
            impact: z.number(),
            audace: z.number(),
            eco: z.number(),
          })
          .optional(),
        a_decouvrir: z
          .object({ id: z.string(), titre: z.string(), annee: z.number(), lien: z.string() })
          .optional(),
        nouvelle_question: QuestionSchema.optional(),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    ({ oeuvre: demande, jeton, reponse: brut }) => {
      // Étape 1 : poser une question.
      if (jeton === undefined) {
        const candidates = toutesLesOeuvres(ctx.musee).filter((o) => o.quiz.length > 0);
        const oeuvre =
          demande === undefined
            ? candidates[ctx.rng(candidates.length)]
            : trouverOeuvre(ctx, demande);
        if (!oeuvre || oeuvre.quiz.length === 0) {
          return erreur(
            `Aucune œuvre « ${demande ?? ""} » avec un quiz. Laissez « oeuvre » vide pour une question au hasard.`,
          );
        }
        const question = poserQuestion(ctx, oeuvre, ctx.rng(oeuvre.quiz.length));
        return reponse(texteQuestion(question), { etape: "question" as const, question });
      }

      // Étape 2 : juger la réponse.
      if (brut === undefined) return erreur("Il manque la réponse (a, b ou c) à côté du jeton.");
      const lu = ctx.jetons.lire(jeton);
      if (!lu.ok) return erreur(RAISONS_JETON[lu.raison]);
      const oeuvre = ctx.musee.trouverOeuvre(lu.contenu.oeuvre);
      const quiz = oeuvre?.quiz[lu.contenu.question];
      if (!oeuvre || !quiz) return erreur(RAISONS_JETON.illisible);
      const choisie = lireChoix(brut, quiz.choix);
      if (choisie === null) {
        // Le jeton reste valable : une réponse illisible ne coûte pas la question.
        return erreur(
          `Réponse illisible : choisissez ${LETTRES.slice(0, quiz.choix.length).join(", ")}.`,
        );
      }
      const bonne = `${LETTRES[quiz.bonne]!}) ${quiz.choix[quiz.bonne]!}`;

      if (choisie !== quiz.bonne) {
        lu.consommer();
        const suivante = poserQuestion(ctx, oeuvre, (lu.contenu.question + 1) % oeuvre.quiz.length);
        return reponse(
          [
            "✗ CE SOUVENIR S'EST BROUILLÉ.",
            `La bonne réponse était ${bonne}.`,
            `Ce qu'il fallait retenir : ${oeuvre.pourquoi}`,
            "",
            "Nouvelle chance :",
            texteQuestion(suivante),
          ].join("\n"),
          {
            etape: "verdict" as const,
            juste: false,
            bonne_reponse: bonne,
            a_retenir: oeuvre.pourquoi,
            nouvelle_question: suivante,
          },
        );
      }

      if (!ctx.autoriserLancer()) {
        // Le jeton n'est pas consommé : la même réponse pourra lancer la bille dans une minute.
        return erreur(
          "La croupière souffle un peu : trop de lancers cette minute. Réessayez dans un instant avec le même jeton.",
        );
      }
      lu.consommer();
      const tirage = tirer(ctx.rng);
      const salle = ctx.musee.trouverSalle(tirage.salle);
      const oeuvresSalle = ctx.musee.oeuvresDeSalle(tirage.salle);
      const decouverte = oeuvresSalle[ctx.rng(Math.max(1, oeuvresSalle.length))];
      const roulette = {
        case: tirage.index,
        couleur: couleurCase(tirage.index),
        salle: tirage.salle,
        nom_salle: salle?.nom ?? tirage.salle,
        lien: liens(ctx.base).salle(tirage.salle),
      };
      const carte = { oeuvre: oeuvre.titre, ...oeuvre.carte };
      const aDecouvrir = decouverte
        ? (({ id, titre, annee, lien }) => ({ id, titre, annee, lien }))(
            fiche(decouverte, ctx.base),
          )
        : undefined;

      return reponse(
        [
          "✓ SOUVENIR CONFIRMÉ.",
          `Fortuna lance la bille… case ${roulette.case}, ${roulette.couleur} : salle ${roulette.nom_salle}.`,
          tirage.salle === "zero"
            ? "Le zéro ! La porte des Archives Corrompues s'ouvre : tout y est faux, et c'est assumé."
            : `Le portail s'ouvre : ${roulette.lien}`,
          `Carte gagnée : « ${carte.oeuvre} » · ${carte.rarete} · impact ${carte.impact}/10 · audace ${carte.audace}/10 · éco ${carte.eco}/10`,
          ...(aDecouvrir
            ? [
                `À découvrir dans cette salle : « ${aDecouvrir.titre} » (${aDecouvrir.annee}) ${aDecouvrir.lien}`,
              ]
            : []),
        ].join("\n"),
        {
          etape: "verdict" as const,
          juste: true,
          bonne_reponse: bonne,
          roulette,
          carte,
          ...(aDecouvrir ? { a_decouvrir: aDecouvrir } : {}),
        },
      );
    },
  );
}
