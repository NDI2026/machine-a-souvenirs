import { randomBytes, randomInt, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Hono } from "hono";
import { CONTENU_BRUT } from "@mas/content";
import { creerCryptoRng } from "@mas/core";
import { creerMachineMcp } from "@mas/mcp";
import { creerCatalogueController } from "./controllers/catalogue.controller";
import { creerQuestionnaireController } from "./controllers/questionnaire.controller";
import { creerOeuvresController } from "./controllers/oeuvres.controller";
import { creerRouletteController } from "./controllers/roulette.controller";
import { creerSallesController } from "./controllers/salles.controller";
import { creerSessionController } from "./controllers/session.controller";
import { LIMITES_PAR_DEFAUT, type Dependances, type Juge } from "./models";
import { creerRoutesApi } from "./routes/api.routes";
import { creerRoutesMcp } from "./routes/mcp.routes";
import { configAzureDepuisEnv, creerClientAzure } from "./services/azure.client";
import { creerJugeIa } from "./services/juge-ia.service";
import { creerJugeLocal } from "./services/juge-local.service";
import { museeService } from "./services/musee.service";
import { creerQuestionnaireService } from "./services/questionnaire.service";
import { creerCatalogueService, lireFichierCatalogue } from "./services/catalogue.service";
import { creerRouletteService } from "./services/roulette.service";
import { creerSessionService } from "./services/session.service";
import { creerModuleTerminal } from "./terminal";

export type { Dependances, Limites, Session } from "./models";

/**
 * Contenu de l'équipe (packages/content/data/salle.json), même source que le site 3D,
 * validé une seule fois au chargement du module.
 */
const CATALOGUE_INITIAL = lireFichierCatalogue(CONTENU_BRUT);

/**
 * Le juge Azure si `AZURE_OPENAI_*` est renseigné, sinon le juge local (sans IA) : le
 * questionnaire de sortie est posé à chaque sortie de salle, même sans Azure.
 */
function jugeDepuisEnv(): Juge {
  const config = configAzureDepuisEnv();
  return config ? creerJugeIa(creerClientAzure(config), randomUUID) : creerJugeLocal();
}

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
    jetonAdmin: process.env.ADMIN_TOKEN,
    secretMcp: process.env.MCP_SECRET?.trim() || randomBytes(32).toString("hex"),
    limites: LIMITES_PAR_DEFAUT,
    ...deps,
    // Lu seulement si les tests n'en fournissent pas.
    juge: "juge" in deps ? deps.juge : jugeDepuisEnv(),
  };
  const demarreLe = config.maintenant();

  const sessions = creerSessionService(config);
  const roulette = creerRouletteService(config.rng, museeService);
  // Une instance par application : chaque test repart du contenu, sans état partagé.
  const catalogue = creerCatalogueService(CATALOGUE_INITIAL);
  const terminal = creerModuleTerminal(museeService, {
    urlPublique: config.urlPublique,
    rng: config.rng,
    maintenant: config.maintenant,
    ...(config.dormir ? { dormir: config.dormir } : {}),
  });

  // Serveur MCP (défi « IA qu'à demander ») : les assistants IA lisent le même musée.
  const mcp = creerMachineMcp({
    musee: museeService,
    rng: config.rng,
    secret: config.secretMcp ?? randomBytes(32).toString("hex"),
    maintenant: config.maintenant,
  });

  const app = new Hono();
  app.route("/", creerRoutesMcp(mcp, { urlPublique: config.urlPublique }));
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
        catalogue: creerCatalogueController(catalogue),
        questionnaire: creerQuestionnaireController(
          creerQuestionnaireService(museeService, config.rng, config.juge),
        ),
      },
      {
        limites: config.limites,
        maintenant: config.maintenant,
        demarreLe,
        jetonAdmin: config.jetonAdmin,
      },
    ),
  );
  if (process.env.NODE_ENV === "production") {
    // Les salles partagent une seule page du build (salle.html) ; le reste est servi en statique (index.ts).
    const pageSalle = readFileSync(
      fileURLToPath(new URL("../../web/dist/salle.html", import.meta.url)),
      "utf8",
    );
    app.get("/salle/:id", (c) => c.html(pageSalle));
  }
  app.notFound(terminal.introuvable);
  // Filet de sécurité : une exception ne fait jamais tomber le serveur ni ne fuit de pile d'appels.
  app.onError((err, c) => {
    console.error("Erreur non gérée :", err);
    return c.json({ erreur: "Erreur interne" }, 500);
  });
  return app;
}
