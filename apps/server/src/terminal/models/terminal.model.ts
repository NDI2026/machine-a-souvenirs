import type { Palette } from "@mas/core/ascii";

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
}

/** Variables Hono posées par le middleware de détection. */
export interface EnvTerminal {
  Variables: { terminal: boolean };
}
