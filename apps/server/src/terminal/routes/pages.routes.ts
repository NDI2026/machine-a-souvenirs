import { Hono } from "hono";
import type { PagesController } from "../controllers/pages.controller";
import { detectionTerminal } from "../middlewares/detection-client.middleware";
import type { EnvTerminal } from "../models/terminal.model";

/**
 * Routes de pages partagées avec le site (défi « curl-moi ça ») : mêmes chemins pour
 * le navigateur et pour curl. Le middleware n'est posé que sur ces routes, jamais sur /api.
 */
export function creerRoutesPages(pages: PagesController) {
  const routes = new Hono<EnvTerminal>();

  routes.get("/", detectionTerminal, pages.accueil);
  routes.get("/jouer", detectionTerminal, pages.jouer);
  routes.get("/plan", detectionTerminal, pages.plan);
  routes.get("/salle/:nom", detectionTerminal, pages.salle);
  routes.get("/salle/:nom/:oeuvre", detectionTerminal, pages.oeuvre);
  routes.get("/rejouer", detectionTerminal, pages.rejouer);
  routes.post("/rejouer", detectionTerminal, pages.rejouer);
  routes.get("/rejouer/:nom", detectionTerminal, pages.rejouer);
  routes.post("/rejouer/:nom", detectionTerminal, pages.rejouer);
  routes.get("/valider/:nom", detectionTerminal, pages.valider);

  return routes;
}
