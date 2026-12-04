import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { CatalogueController } from "../controllers/catalogue.controller";
import type { QuestionnaireController } from "../controllers/questionnaire.controller";
import type { OeuvresController } from "../controllers/oeuvres.controller";
import type { RouletteController } from "../controllers/roulette.controller";
import type { SallesController } from "../controllers/salles.controller";
import type { SessionController } from "../controllers/session.controller";
import { corpsJson, type EnvCorpsJson } from "../middlewares/corps-json.middleware";
import { creerJetonAdmin } from "../middlewares/jeton-admin.middleware";
import { creerLimiteDebit } from "../middlewares/limite-debit.middleware";
import type { Limites } from "../models/limites.model";

export interface ControllersApi {
  salles: SallesController;
  oeuvres: OeuvresController;
  session: SessionController;
  roulette: RouletteController;
  catalogue: CatalogueController;
  questionnaire: QuestionnaireController;
}

export interface OptionsApi {
  limites: Limites;
  maintenant: () => number;
  demarreLe: number;
  /** Jeton des écritures du catalogue ; absent → lecture seule. */
  jetonAdmin?: string | undefined;
}

/** API JSON utilisée par le front 3D (montée sur /api). */
export function creerRoutesApi(
  { salles, oeuvres, session, roulette, catalogue, questionnaire }: ControllersApi,
  { limites, maintenant, demarreLe, jetonAdmin }: OptionsApi,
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

  // Questionnaire de sortie de salle : la vérification appelle l'IA (payant), d'où sa limite.
  api.get("/salles/:id/questionnaire", questionnaire.poser);
  api.post(
    "/salles/:id/questionnaire",
    limite(limites.questionnaire),
    bodyLimit({
      maxSize: limites.corpsQuestionnaireMaxOctets,
      onError: (c) => c.json({ erreur: "Corps trop volumineux" }, 413),
    }),
    corpsJson,
    questionnaire.verifier,
  );

  api.post("/session", limite(limites.session), limiteCorps, corpsJson, session.creer);
  api.get("/me", session.moi);
  api.get("/eroom", session.eroom);
  api.post("/eroom/mesure", limiteCorps, corpsJson, session.mesurerEroom);

  api.post("/roulette", limite(limites.roulette), limiteCorps, corpsJson, roulette.tirer);

  // Catalogue éditable : lecture libre, écritures limitées et protégées par ADMIN_TOKEN.
  // Le jeton est vérifié avant de lire le corps.
  const admin = [limite(limites.catalogue), creerJetonAdmin(jetonAdmin)] as const;
  const corpsCatalogue = [
    bodyLimit({
      maxSize: limites.corpsCatalogueMaxOctets,
      onError: (c) => c.json({ erreur: "Corps trop volumineux" }, 413),
    }),
    corpsJson,
  ] as const;

  api.get("/catalogue/salles", catalogue.listerSalles);
  api.post("/catalogue/salles", ...admin, ...corpsCatalogue, catalogue.creerSalle);
  api.get("/catalogue/salles/:id", catalogue.lireSalle);
  api.put("/catalogue/salles/:id", ...admin, ...corpsCatalogue, catalogue.remplacerSalle);
  api.patch("/catalogue/salles/:id", ...admin, ...corpsCatalogue, catalogue.renommerSalle);
  api.delete("/catalogue/salles/:id", ...admin, catalogue.supprimerSalle);
  api.get("/catalogue/salles/:id/oeuvres", catalogue.oeuvresDeSalle);
  api.post("/catalogue/salles/:id/oeuvres", ...admin, ...corpsCatalogue, catalogue.creerOeuvre);
  api.get("/catalogue/oeuvres/:id", catalogue.lireOeuvre);
  api.put("/catalogue/oeuvres/:id", ...admin, ...corpsCatalogue, catalogue.remplacerOeuvre);
  api.delete("/catalogue/oeuvres/:id", ...admin, catalogue.supprimerOeuvre);

  // Un `notFound` de sous-application est ignoré par Hono une fois montée : route attrape-tout.
  api.all("*", (c) => c.json({ erreur: "Route inconnue" }, 404));
  return api;
}
