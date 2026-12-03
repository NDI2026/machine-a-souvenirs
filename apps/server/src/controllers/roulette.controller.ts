import type { Context } from "hono";
import type { EnvCorpsJson } from "../middlewares/corps-json.middleware";
import { TirageSchema } from "../models";
import type { RouletteService } from "../services/roulette.service";

export function creerRouletteController(roulette: RouletteService) {
  return {
    /** POST /api/roulette : tire la case côté serveur. */
    tirer: (c: Context<EnvCorpsJson>) => {
      const corps = TirageSchema.safeParse(c.var.corps);
      if (!corps.success) return c.json({ erreur: "Pari ou mise invalide" }, 400);
      return c.json(roulette.tirer());
    },
  };
}

export type RouletteController = ReturnType<typeof creerRouletteController>;
