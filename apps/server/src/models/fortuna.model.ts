import { z } from "zod";

/** Corps de POST /api/visite/entree : la salle où entre le visiteur. */
export const EntreeSalleSchema = z.object({
  salleId: z.string().min(1).max(40),
});

/** Corps de POST /api/fortuna/reponse. Le texte est ensuite validé par `validerReponse`. */
export const CorpsReponseSchema = z.object({
  texte: z.unknown().optional(),
});
