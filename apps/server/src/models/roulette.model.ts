import { z } from "zod";
import { SALLES_ROUE, type SalleRoue } from "@mas/core";

/** Corps de POST /api/roulette. */
export const TirageSchema = z.object({
  /** Pari sur une case (réservé au défi All in, accepté mais pas encore utilisé). */
  pari: z.enum(SALLES_ROUE).optional(),
  /** Mise en Chronos (réservée au défi All in, acceptée mais ignorée pour l'instant). */
  mise: z.number().int().min(0).max(1000).optional(),
});
export type Tirage = z.infer<typeof TirageSchema>;

/** Résultat renvoyé au client, qui n'a plus qu'à animer la roulette jusqu'à cette case. */
export interface ResultatTirage {
  case: number;
  salle: SalleRoue;
  nom: string;
}
