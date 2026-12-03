import { Hono } from "hono";
import type { OeuvresController } from "../controllers/oeuvres.controller";
import type { RouletteController } from "../controllers/roulette.controller";
import type { SallesController } from "../controllers/salles.controller";
import type { SessionController } from "../controllers/session.controller";
import { corpsJson, type EnvCorpsJson } from "../middlewares/corps-json.middleware";

export interface ControllersApi {
  salles: SallesController;
  oeuvres: OeuvresController;
  session: SessionController;
  roulette: RouletteController;
}

/** API JSON utilisée par le front 3D (montée sur /api). */
export function creerRoutesApi({ salles, oeuvres, session, roulette }: ControllersApi) {
  const api = new Hono<EnvCorpsJson>();

  api.get("/salles", salles.lister);
  api.get("/salles/:id", salles.detail);
  api.get("/oeuvres/:id", oeuvres.detail);

  api.post("/session", corpsJson, session.creer);
  api.get("/me", session.moi);

  api.post("/roulette", corpsJson, roulette.tirer);

  // Un `notFound` de sous-application est ignoré par Hono une fois montée : route attrape-tout.
  api.all("*", (c) => c.json({ erreur: "Route inconnue" }, 404));
  return api;
}
