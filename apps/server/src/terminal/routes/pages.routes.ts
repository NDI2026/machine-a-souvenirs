import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { PagesController } from "../controllers/pages.controller";
import type { RouletteTerminalController } from "../controllers/roulette.controller";
import { creerLimiteDebit } from "../../middlewares/limite-debit.middleware";
import { detectionTerminal } from "../middlewares/detection-client.middleware";
import type { EnvTerminal, LimitesRoulette } from "../models/terminal.model";

export interface OptionsRoutesPages {
  limites: LimitesRoulette;
  maintenant: () => number;
}

/**
 * Routes de pages partagées avec le site (défi « curl-moi ça ») : mêmes chemins pour
 * le navigateur et pour curl. Le middleware n'est posé que sur ces routes, jamais sur /api.
 */
export function creerRoutesPages(
  pages: PagesController,
  roulette: RouletteTerminalController,
  { limites, maintenant }: OptionsRoutesPages,
) {
  const routes = new Hono<EnvTerminal>();
  // Un lancer coûte : animation diffusée ≈ 6 s, ou tirage. Limité par client.
  const limiteLancers = creerLimiteDebit({
    ...limites.debit,
    maintenant,
    refus: roulette.tropDeLancers,
  });
  const limiteFormulaire = bodyLimit({
    maxSize: limites.corpsMaxOctets,
    onError: (c) => c.text("Formulaire trop volumineux.\n", 413),
  });

  routes.get("/", detectionTerminal, pages.accueil);
  routes.get("/plan", detectionTerminal, pages.plan);
  routes.get("/salle/:id", detectionTerminal, pages.salle);
  routes.get("/oeuvre/:id", detectionTerminal, pages.oeuvre);
  routes.get("/roulette", detectionTerminal, roulette.regles);
  routes.get("/roulette/live", detectionTerminal, limiteLancers, roulette.animation);
  routes.get("/roulette/live/:pari", detectionTerminal, limiteLancers, roulette.animation);
  routes.post("/roulette", detectionTerminal, limiteLancers, limiteFormulaire, roulette.tirage);
  routes.get("/manette.sh", pages.manette);

  return routes;
}
