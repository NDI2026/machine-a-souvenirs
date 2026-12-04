import { randomInt, randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { Hono } from "hono";
import { creerCryptoRng } from "@mas/core";
import { creerOeuvresController } from "./controllers/oeuvres.controller";
import { creerRouletteController } from "./controllers/roulette.controller";
import { creerSallesController } from "./controllers/salles.controller";
import { creerSessionController } from "./controllers/session.controller";
import { LIMITES_PAR_DEFAUT, type Dependances } from "./models";
import { creerRoutesApi } from "./routes/api.routes";
import { museeService } from "./services/musee.service";
import { creerRouletteService } from "./services/roulette.service";
import { creerSessionService } from "./services/session.service";
import { ajouterPagesEroom } from "./eroom/pages";
import { creerModuleTerminal } from "./terminal";

export type { Dependances, Limites, Session } from "./models";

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
    limites: LIMITES_PAR_DEFAUT,
    ...deps,
  };
  const demarreLe = config.maintenant();

  const sessions = creerSessionService(config);
  const roulette = creerRouletteService(config.rng, museeService);
  const terminal = creerModuleTerminal(museeService, { urlPublique: config.urlPublique });

  const app = new Hono();
  // Module terminal (curl), à part : monté avant le front, les navigateurs passent leur chemin.
  app.route("/", terminal.routes);
  app.route(
    "/api",
    creerRoutesApi(
      {
        salles: creerSallesController(museeService),
        oeuvres: creerOeuvresController(museeService),
        session: creerSessionController(sessions),
        roulette: creerRouletteController(roulette),
      },
      { limites: config.limites, maintenant: config.maintenant, demarreLe },
    ),
  );
  if (process.env.NODE_ENV === "production") {
    const dist = fileURLToPath(new URL("../../web/dist/", import.meta.url));
    ajouterPagesEroom(app, sessions, museeService, dist);
  }
  app.notFound(terminal.introuvable);
  // Filet de sécurité : une exception ne fait jamais tomber le serveur ni ne fuit de pile d'appels.
  app.onError((err, c) => {
    console.error("Erreur non gérée :", err);
    return c.json({ erreur: "Erreur interne" }, 500);
  });
  return app;
}
