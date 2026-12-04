import type { Rng } from "@mas/core";
import type { Jetons } from "./jeton";
import type { MuseeLecture } from "./musee";

/** Ce que chaque tool reçoit : le musée, l'adresse du site, et l'état partagé du serveur. */
export interface ContexteOutils {
  musee: MuseeLecture;
  /** Adresse publique du site, sans « / » final : https://… */
  base: string;
  rng: Rng;
  jetons: Jetons;
  /** Vrai si un lancer de roulette est encore permis cette minute. */
  autoriserLancer: () => boolean;
  maintenant: () => number;
}

/** Réponse d'un tool : le texte pour la conversation, et les mêmes données structurées. */
export function reponse<T extends Record<string, unknown>>(texte: string, donnees: T) {
  return { content: [{ type: "text" as const, text: texte }], structuredContent: donnees };
}

/** Erreur lisible par l'IA (elle peut corriger son appel), pas une exception. */
export function erreur(texte: string) {
  return { content: [{ type: "text" as const, text: texte }], isError: true };
}
