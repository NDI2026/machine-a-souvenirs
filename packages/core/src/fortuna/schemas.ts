import { z } from "zod";

/** Longueur maximale du retour de Fortuna, une fois nettoyé. */
export const FEEDBACK_MAX = 600;
/** Longueur maximale d'une question de retour. */
export const QUESTION_MAX = 300;
/** Longueur maximale d'un point de la grille. */
export const POINT_MAX = 200;

const point = z.string().trim().min(1).max(POINT_MAX);

/**
 * Question de retour et sa grille (points clés attendus), telles que l'IA doit les produire.
 * Les champs inconnus sont ignorés (comportement par défaut de zod).
 */
export const QuestionIASchema = z.object({
  question: z.string().trim().min(8).max(QUESTION_MAX),
  grille: z.array(point).min(1).max(4),
  /** Identifiants des œuvres sur lesquelles porte la question. */
  oeuvres: z.array(z.string()).max(4).default([]),
});
export type QuestionIA = z.infer<typeof QuestionIASchema>;

export const NIVEAUX = ["juste", "partiel", "a_revoir"] as const;
export type Niveau = (typeof NIVEAUX)[number];

/** Verdict de l'évaluation d'une réponse, tel que l'IA doit le produire. */
export const VerdictSchema = z.object({
  verdict: z.enum(NIVEAUX),
  points_couverts: z.array(point).max(4).default([]),
  points_manquants: z.array(point).max(4).default([]),
  feedback: z
    .string()
    .trim()
    .min(1)
    .max(FEEDBACK_MAX * 2),
  oeuvre_a_revoir: z.string().nullish(),
});
export type VerdictIA = z.infer<typeof VerdictSchema>;

/** Verdict renvoyé aux clients : nettoyé, et `oeuvre_a_revoir` garanti dans la salle. */
export interface Verdict {
  verdict: Niveau;
  points_couverts: string[];
  points_manquants: string[];
  feedback: string;
  oeuvre_a_revoir?: string;
  /** `ia` : évalué par le modèle · `local` : repli sans LLM (mots-clés). */
  source: "ia" | "local";
}
