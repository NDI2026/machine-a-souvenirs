import type { Rng } from "@mas/core";
import type { Palette } from "@mas/core/ascii";
import type { QuizIaService } from "../services/quiz-ia.service";

/** Ce dont un écran a besoin pour se dessiner. */
export interface Contexte {
  /** URL publique du site, affichée dans les commandes à copier. */
  base: string;
  palette: Palette;
}

/** Réglages du module terminal. */
export interface OptionsTerminal {
  /** URL publique affichée dans les commandes (ex. https://mon-domaine). Sinon : celle de la requête. */
  urlPublique?: string | undefined;
  /** Générateur aléatoire utilisé pour la roulette terminal. */
  rng?: Rng | undefined;
  /** Service de génération/vérification de questions (statique par défaut, remplaçable par une API IA). */
  quizIa?: QuizIaService | undefined;
}

/** Variables Hono posées par le middleware de détection. */
export interface EnvTerminal {
  Variables: { terminal: boolean };
}
