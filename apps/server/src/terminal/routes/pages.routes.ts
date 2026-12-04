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
  routes.get("/plan", detectionTerminal, pages.plan);
  routes.get("/salle/:id", detectionTerminal, pages.salle);
  routes.get("/oeuvre/:id", detectionTerminal, pages.oeuvre);
  routes.get("/manette.sh", pages.manette);

  return routes;
}
