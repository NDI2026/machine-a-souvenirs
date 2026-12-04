import { z } from "zod";
import { SALLES_ROUE, type Rng } from "@mas/core";
import type { Palette } from "@mas/core/ascii";
import type { RegleDebit } from "../../models/limites.model";

/** Ce dont un écran a besoin pour se dessiner. */
export interface Contexte {
  /** URL publique du site, affichée dans les commandes à copier. */
  base: string;
  palette: Palette;
  /** Faux avec `?nocolor` : la roue est alors dessinée en caractères (.:-=+*#%@). */
  couleurs?: boolean;
}

/** Garde-fous de la roulette du terminal. */
export interface LimitesRoulette {
  /** Lancers (animés ou non) par client. */
  debit: RegleDebit;
  /** Animations diffusées en même temps : au-delà, on sert directement le résultat fixe. */
  animationsSimultanees: number;
  /** Taille maximale du formulaire de POST /roulette, en octets. */
  corpsMaxOctets: number;
}

export const LIMITES_ROULETTE_PAR_DEFAUT: LimitesRoulette = {
  debit: { max: 30, fenetreMs: 60_000 },
  animationsSimultanees: 50,
  corpsMaxOctets: 1024,
};

/** Réglages du module terminal. */
export interface OptionsTerminal {
  /** URL publique affichée dans les commandes (ex. https://mon-domaine). Sinon : celle de la requête. */
  urlPublique?: string | undefined;
  /** Hasard de la roulette (cryptographique en production). */
  rng?: Rng;
  /** Horloge (ms) : coupe l'animation au-delà de 8 s. */
  maintenant?: () => number;
  /** Attente entre deux images de l'animation (remplaçable dans les tests). */
  dormir?: (ms: number) => Promise<void>;
  limitesRoulette?: LimitesRoulette;
}

/** Variables Hono posées par le middleware de détection. */
export interface EnvTerminal {
  Variables: { terminal: boolean };
}

/** Pari envoyé par curl : `-d pari=espace -d pseudo=moi` (ou `-G` pour /roulette/live). */
export const PariSchema = z.object({
  pari: z.enum(SALLES_ROUE).optional(),
  pseudo: z
    .string()
    .trim()
    .min(1)
    .max(24)
    .regex(/^[\p{L}\p{N} _-]+$/u)
    .optional(),
});
