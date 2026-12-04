import { randomInt, randomUUID } from "node:crypto";
import { Hono } from "hono";
import { creerCryptoRng } from "@mas/core";
import { creerOeuvresController } from "./controllers/oeuvres.controller";
import { creerRouletteController } from "./controllers/roulette.controller";
import { creerSallesController } from "./controllers/salles.controller";
import { creerSessionController } from "./controllers/session.controller";
import type { Dependances } from "./models";
import { creerRoutesApi } from "./routes/api.routes";
import { museeTerminalService } from "./services/crud_salle";
import { museeService } from "./services/musee.service";
import { creerRouletteService } from "./services/roulette.service";
import { creerSessionService } from "./services/session.service";
import { creerModuleTerminal } from "./terminal";

export type { Dependances, Session } from "./models";

/**
 * Assemble l'application : dépendances → services → controllers → routes.
 * `index.ts` y ajoute ensuite le front compilé (production).
 */
export function creerApp(deps: Partial<Dependances> = {}) {
  const config: Dependances = {
    rng: creerCryptoRng(randomInt),
    sessions: new Map(),
    genererId: randomUUID,
    maintenant: Date.now,
    urlPublique: process.env.PUBLIC_URL,
    ...deps,
  };

  const sessions = creerSessionService(config);
  const roulette = creerRouletteService(config.rng, museeService);
  const terminal = creerModuleTerminal(museeTerminalService, {
    urlPublique: config.urlPublique,
    rng: config.rng,
  });

  const app = new Hono();
  // Module terminal (curl), à part : monté avant le front, les navigateurs passent leur chemin.
  app.route("/", terminal.routes);
  app.route(
    "/api",
    creerRoutesApi({
      salles: creerSallesController(museeService),
      oeuvres: creerOeuvresController(museeService),
      session: creerSessionController(sessions),
      roulette: creerRouletteController(roulette),
    }),
  );
  app.notFound(terminal.introuvable);
  return app;
}
