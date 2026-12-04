import type { Context } from "hono";
import type { EnvCorpsJson } from "../middlewares/corps-json.middleware";
import { TirageSchema } from "../models";
import type { RouletteService } from "../services/roulette.service";

/** Appelé après chaque tirage (suivi de visite du défi All in). */
export type NoterTirage = (c: Context, salle: string) => void;

export function creerRouletteController(
  roulette: RouletteService,
  noterTirage: NoterTirage = () => undefined,
) {
  return {
    /** POST /api/roulette : tire la case côté serveur. Fonctionne sans mise ni pari. */
    tirer: (c: Context<EnvCorpsJson>) => {
      const corps = TirageSchema.safeParse(c.var.corps);
      if (!corps.success) return c.json({ erreur: "Pari ou mise invalide" }, 400);
      const tirage = roulette.tirer();
      noterTirage(c, tirage.salle);
      return c.json(tirage);
    },
  };
}

export type RouletteController = ReturnType<typeof creerRouletteController>;
