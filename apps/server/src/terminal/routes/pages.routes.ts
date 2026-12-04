import { Hono, type Context, type MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { FortunaController } from "../controllers/fortuna.controller";
import type { PagesController } from "../controllers/pages.controller";
import type { RouletteTerminalController } from "../controllers/roulette.controller";
import { creerLimiteDebit } from "../../middlewares/limite-debit.middleware";
import { detectionTerminal } from "../middlewares/detection-client.middleware";
import type { EnvTerminal, LimitesRoulette } from "../models/terminal.model";

export interface OptionsRoutesPages {
  limites: LimitesRoulette;
  maintenant: () => number;
}

/** Pose `mw` seulement quand `condition` est vraie (sinon, on passe à la suite). */
const si =
  (
    condition: (c: Context<EnvTerminal>) => boolean,
    mw: MiddlewareHandler,
  ): MiddlewareHandler<EnvTerminal> =>
  async (c, next) =>
    condition(c) ? mw(c, next) : next();

const enTerminal = (c: Context<EnvTerminal>) => c.var.terminal;
const veutLaRoulette = (c: Context<EnvTerminal>) =>
  c.var.terminal && c.req.query("roulette") !== undefined;

/**
 * Routes de pages partagées avec le site (défi « curl-moi ça ») : exactement les adresses
 * du front (/ et /salle/<id>), deux rendus selon le client. Aucune route propre au terminal,
 * hormis le fichier /manette.sh. Le middleware n'est posé que sur ces routes, jamais sur /api.
 *
 * - GET  /                       le hall : la rotonde et les commandes ;
 * - GET  /?roulette[=salle]      la roulette du hall, animée (≈ 6 s) ;
 * - POST /  (pari=salle)         la roulette, tirage immédiat ;
 * - GET  /salle/<id>             une salle et ses œuvres ;
 * - GET  /salle/<id>?oeuvre=<id> la salle ouverte sur une œuvre (comme le site 3D),
 *                                avec la question de Fortuna ;
 * - POST /salle/<id> (oeuvre=…, reponse=b) répondre : juste, la roulette vous emmène.
 */
export function creerRoutesPages(
  pages: PagesController,
  roulette: RouletteTerminalController,
  fortuna: FortunaController,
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

  routes.get("/", detectionTerminal, si(veutLaRoulette, limiteLancers), (c, next) =>
    veutLaRoulette(c) ? roulette.animation(c, next) : pages.accueil(c, next),
  );
  routes.post(
    "/",
    detectionTerminal,
    si(enTerminal, limiteLancers),
    si(enTerminal, limiteFormulaire),
    roulette.tirage,
  );
  routes.get("/salle/:id", detectionTerminal, pages.salle);
  // Répondre à Fortuna peut lancer la roulette : même limite que les lancers.
  routes.post(
    "/salle/:id",
    detectionTerminal,
    si(enTerminal, limiteLancers),
    si(enTerminal, limiteFormulaire),
    fortuna.repondre,
  );
  routes.get("/manette.sh", pages.manette);

  return routes;
}
