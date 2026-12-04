import type { Oeuvre } from "@mas/content";

/**
 * Le quiz des œuvres, côté terminal : les questions viennent du contenu de l'équipe
 * (champ `quiz` de chaque œuvre, le même que sur le site), pas d'une banque à part.
 * On répond par la lettre du choix (`-d reponse=b`), son numéro, ou son texte.
 */

export const LETTRES = ["a", "b", "c", "d"] as const;

export interface QuestionQuiz {
  oeuvre: Oeuvre;
  /** Rang de la question dans le quiz de l'œuvre, à partir de 1. */
  numero: number;
  total: number;
  q: string;
  choix: string[];
  /** Index (à partir de 0) de la bonne réponse. */
  bonne: number;
}

export interface Verdict {
  question: QuestionQuiz;
  /** Index du choix compris dans la réponse. */
  choisie: number;
  juste: boolean;
}

/** Sans accents, en minuscules, la ponctuation réduite à des espaces simples. */
export function normaliserTexte(texte: string): string {
  return texte
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** La question `numero` (à partir de 1) du quiz de l'œuvre, ou `null` si elle n'existe pas. */
export function questionDe(oeuvre: Oeuvre, numero = 1): QuestionQuiz | null {
  const question = oeuvre.quiz[numero - 1];
  if (!question || !Number.isInteger(numero) || numero < 1) return null;
  return { oeuvre, numero, total: oeuvre.quiz.length, ...question };
}

/**
 * Le choix désigné par une réponse : « b », « B) », « 2 », ou le texte du choix
 * (sans tenir compte des accents ni des majuscules). `null` si rien ne correspond.
 */
export function lireChoix(reponse: string, choix: string[]): number | null {
  const propre = normaliserTexte(reponse);
  if (!propre) return null;
  const lettre = LETTRES.indexOf(propre as (typeof LETTRES)[number]);
  if (lettre >= 0 && lettre < choix.length) return lettre;
  if (/^\d$/.test(propre)) {
    const rang = Number(propre) - 1;
    return rang >= 0 && rang < choix.length ? rang : null;
  }
  const exact = choix.findIndex((c) => normaliserTexte(c) === propre);
  return exact >= 0 ? exact : null;
}

export function verifier(question: QuestionQuiz, reponse: string): Verdict | null {
  const choisie = lireChoix(reponse, question.choix);
  if (choisie === null) return null;
  return { question, choisie, juste: choisie === question.bonne };
}
