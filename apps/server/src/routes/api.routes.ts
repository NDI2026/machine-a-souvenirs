import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { OeuvresController } from "../controllers/oeuvres.controller";
import type { RouletteController } from "../controllers/roulette.controller";
import type { SallesController } from "../controllers/salles.controller";
import type { SessionController } from "../controllers/session.controller";
import { corpsJson, type EnvCorpsJson } from "../middlewares/corps-json.middleware";
import { creerLimiteDebit } from "../middlewares/limite-debit.middleware";
import type { Limites } from "../models/limites.model";

export interface ControllersApi {
  salles: SallesController;
  oeuvres: OeuvresController;
  session: SessionController;
  roulette: RouletteController;
}

export interface OptionsApi {
  limites: Limites;
  maintenant: () => number;
  demarreLe: number;
}

/** API JSON utilisée par le front 3D (montée sur /api). */
export function creerRoutesApi(
  { salles, oeuvres, session, roulette }: ControllersApi,
  { limites, maintenant, demarreLe }: OptionsApi,
) {
  const api = new Hono<EnvCorpsJson>();
  const limite = (regle: Limites["api"]) => creerLimiteDebit({ ...regle, maintenant });
  // Le corps est refusé (413) avant d'être lu en entier s'il dépasse la limite.
  const limiteCorps = bodyLimit({
    maxSize: limites.corpsMaxOctets,
    onError: (c) => c.json({ erreur: "Corps trop volumineux" }, 413),
  });

  // Santé : hors limitation, pour que la supervision voie toujours le serveur.
  api.get("/sante", (c) =>
    c.json({ statut: "ok", depuisSecondes: Math.floor((maintenant() - demarreLe) / 1000) }),
  );

  api.use("*", limite(limites.api));

  api.get("/salles", salles.lister);
  api.get("/salles/:id", salles.detail);
  api.get("/oeuvres/:id", oeuvres.detail);

  api.post("/session", limite(limites.session), limiteCorps, corpsJson, session.creer);
  api.get("/me", session.moi);
  api.get("/eroom", session.eroom);
  api.post("/eroom/mesure", limiteCorps, corpsJson, session.mesurerEroom);

  api.post("/roulette", limite(limites.roulette), limiteCorps, corpsJson, roulette.tirer);

  // Un `notFound` de sous-application est ignoré par Hono une fois montée : route attrape-tout.
  api.all("*", (c) => c.json({ erreur: "Route inconnue" }, 404));
  return api;
}
