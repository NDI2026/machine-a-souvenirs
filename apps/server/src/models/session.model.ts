import { z } from "zod";

/** Nom du cookie qui porte l'identifiant de session. */
export const COOKIE_SESSION = "sid";

/** Durée de vie d'une session : 24 h. */
export const DUREE_SESSION_SECONDES = 60 * 60 * 24;

export const PSEUDO_PAR_DEFAUT = "Visiteur anonyme";

export interface Session {
  id: string;
  pseudo: string;
  creeeLe: number;
}

/** Corps de POST /api/session. */
export const CreationSessionSchema = z.object({
  pseudo: z
    .string()
    .trim()
    .min(1)
    .max(24)
    .regex(/^[\p{L}\p{N} _-]+$/u, "lettres, chiffres, espaces, _ et - uniquement")
    .optional(),
});
export type CreationSession = z.infer<typeof CreationSessionSchema>;
