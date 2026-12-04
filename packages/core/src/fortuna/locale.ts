import type { Rng } from "../rng";
import type { ContenuSalle, OeuvreContenu, QuestionDeRetour } from "./contenu";
import type { Niveau, Verdict } from "./schemas";

/**
 * Fortuna sans LLM : sert de **repli** quand l'IA est indisponible, et d'**IA simulée**
 * déterministe pour les tests et le développement du front.
 * Questions tirées du contenu de la salle, évaluation par mots-clés tolérante aux fautes.
 */

const MOTS_VIDES = new Set(
  (
    "les des une un le la de du et en au aux a l d que qui quoi dont ou est sont pour par sur " +
    "dans avec sans ce cet cette ces se sa son ses leur leurs il elle ils elles on nous vous je " +
    "tu ne pas plus tres bien aussi comme mais donc car c y n qu s m t j etait ete etre avoir " +
    "fait faire premier premiere"
  ).split(" "),
);

/** Minuscules, sans accents, seulement lettres et chiffres séparés par des espaces. */
export function normaliser(texte: string): string {
  let sortie = "";
  for (const c of texte.normalize("NFD").toLowerCase()) {
    const cp = c.codePointAt(0)!;
    if (cp >= 0x300 && cp <= 0x36f) continue; // accents combinants
    const alnum = (cp >= 0x61 && cp <= 0x7a) || (cp >= 0x30 && cp <= 0x39);
    sortie += alnum ? c : " ";
  }
  return sortie.split(" ").filter(Boolean).join(" ");
}

/** Mots porteurs de sens (sans mots vides), sans accents. */
export function motsCles(texte: string): string[] {
  return normaliser(texte)
    .split(" ")
    .filter((m) => /^\d+$/.test(m) || (m.length >= 3 && !MOTS_VIDES.has(m)));
}

/** Distance d'édition (Levenshtein), arrêtée dès qu'elle dépasse `max`. */
export function distance(a: string, b: string, max = 2): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let precedente = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const ligne = [i];
    let minLigne = i;
    for (let j = 1; j <= b.length; j++) {
      const cout = a[i - 1] === b[j - 1] ? 0 : 1;
      const v = Math.min(precedente[j]! + 1, ligne[j - 1]! + 1, precedente[j - 1]! + cout);
      ligne.push(v);
      minLigne = Math.min(minLigne, v);
    }
    if (minLigne > max) return max + 1;
    precedente = ligne;
  }
  return precedente[b.length]!;
}

/** Tolérance aux fautes : aucune sur les nombres et mots courts, 1 dès 5 lettres, 2 dès 9. */
function tolerance(mot: string): number {
  if (/^\d+$/.test(mot) || mot.length < 5) return 0;
  return mot.length >= 9 ? 2 : 1;
}

/** Un mot attendu est-il présent dans la réponse (au pluriel, avec une faute…) ? */
function present(attendu: string, reponse: readonly string[]): boolean {
  const tol = tolerance(attendu);
  return reponse.some(
    (m) =>
      m === attendu ||
      (tol > 0 && distance(m, attendu, tol) <= tol) ||
      (attendu.length >= 5 && m.length >= 5 && (m.startsWith(attendu) || attendu.startsWith(m))),
  );
}

/** Un point de la grille est couvert si au moins la moitié de ses mots-clés sont présents. */
export function pointCouvert(point: string, reponse: string): boolean {
  const attendus = motsCles(point);
  if (attendus.length === 0) return false;
  const mots = motsCles(reponse);
  const trouves = attendus.filter((a) => present(a, mots)).length;
  return trouves >= Math.ceil(attendus.length / 2);
}

const FEEDBACKS: Record<Niveau, string> = {
  juste: "Bien vu : vous avez retenu l'essentiel de cette salle.",
  partiel: "C'est un bon début. Il manque un élément ; un détour par l'œuvre vous le rappellera.",
  a_revoir:
    "Ce souvenir s'est un peu effacé. Retournez voir l'œuvre, puis retentez votre chance : " +
    "aucune pénalité.",
};

/** Évaluation par mots-clés de la grille. */
export function evaluerLocalement(q: QuestionDeRetour, reponse: string): Verdict {
  const couverts = q.grille.filter((p) => pointCouvert(p, reponse));
  const manquants = q.grille.filter((p) => !couverts.includes(p));
  let verdict: Niveau = "partiel";
  if (manquants.length === 0) verdict = "juste";
  else if (couverts.length === 0) verdict = "a_revoir";
  return {
    verdict,
    points_couverts: couverts,
    points_manquants: manquants,
    feedback: FEEDBACKS[verdict],
    ...(verdict !== "juste" && q.oeuvres[0] ? { oeuvre_a_revoir: q.oeuvres[0] } : {}),
    source: "local",
  };
}

interface Brouillon {
  question: string;
  grille: string[];
}

function questionQuiz(o: OeuvreContenu): Brouillon | null {
  const quiz = o.quiz?.[0];
  const bonne = quiz?.choix[quiz.bonne];
  return quiz && bonne ? { question: quiz.q, grille: [bonne] } : null;
}

const questionAnnee = (o: OeuvreContenu): Brouillon => ({
  question: `En quelle année situe-t-on « ${o.titre} » ? Que s'est-il passé ?`,
  grille: [String(o.annee)],
});

/** « NASA, ESA et CSA » → trois points : citer un seul acteur donne déjà « partiel ». */
export function decouperAuteurs(auteurs: string): string[] {
  const parties = auteurs
    .split(/,| et /)
    .map((p) => p.trim())
    .filter(Boolean);
  return parties.length > 0 ? parties.slice(0, 4) : [auteurs];
}

const questionAuteurs = (o: OeuvreContenu): Brouillon => ({
  question: `Qui est à l'origine de « ${o.titre} » ?`,
  grille: decouperAuteurs(o.auteurs),
});

/**
 * Question de retour sans LLM : une œuvre de la salle et un modèle de question (quiz, année ou
 * auteurs), choisis avec `rng`. La grille vient **uniquement** des champs de l'œuvre.
 */
export function genererQuestionLocale(salle: ContenuSalle, rng: Rng): QuestionDeRetour {
  if (salle.oeuvres.length === 0) {
    return {
      salleId: salle.id,
      question: `Qu'avez-vous retenu de la salle ${salle.nom} ?`,
      grille: [salle.nom],
      oeuvres: [],
      source: "local",
    };
  }
  const oeuvre = salle.oeuvres[rng(salle.oeuvres.length)]!;
  const modele = rng(3);
  const quiz = modele === 0 ? questionQuiz(oeuvre) : null;
  const brouillon = quiz ?? (modele === 1 ? questionAnnee(oeuvre) : questionAuteurs(oeuvre));
  return { salleId: salle.id, ...brouillon, oeuvres: [oeuvre.id], source: "local" };
}
