import { randomInt, randomUUID } from "node:crypto";
import { Hono, type Context } from "hono";
import { creerCryptoRng, type Rng } from "@mas/core";
import { creerCroupiereAvecRepli, creerCroupiereLocale, type Croupiere } from "@mas/core/fortuna";
import { creerFortunaController } from "./controllers/fortuna.controller";
import { creerOeuvresController } from "./controllers/oeuvres.controller";
import { creerRouletteController } from "./controllers/roulette.controller";
import { creerSallesController } from "./controllers/salles.controller";
import { creerSessionController, sessionDe } from "./controllers/session.controller";
import { LIMITES_PAR_DEFAUT, type Dependances } from "./models";
import { creerRoutesApi } from "./routes/api.routes";
import {
  configLlmDepuisEnv,
  creerCroupiereLlm,
  decrireLlm,
} from "./services/croupiere-llm.service";
import { creerFortunaService } from "./services/fortuna.service";
import { museeService } from "./services/musee.service";
import { creerRouletteService } from "./services/roulette.service";
import { creerSessionService } from "./services/session.service";
import { creerModuleTerminal } from "./terminal";

export type { Dependances, Limites, Session } from "./models";

/**
 * Fortuna : le modèle configuré (FORTUNA_LLM_* pour une API compatible OpenAI comme Qwen,
 * ou AZURE_OPENAI_*), avec repli sans LLM à la moindre erreur ; sans configuration,
 * directement Fortuna sans LLM (le site marche sans clé).
 */
export function croupiereParDefaut(
  rng: Rng,
  env: Record<string, string | undefined> = process.env,
): Croupiere {
  const locale = creerCroupiereLocale(rng);
  const llm = configLlmDepuisEnv(env);
  if (!llm) return locale;
  console.info(`Fortuna parle avec ${decrireLlm(llm)}`);
  return creerCroupiereAvecRepli(
    creerCroupiereLlm(llm, { genererNonce: () => randomUUID().replaceAll("-", "") }),
    locale,
    (erreur) => console.warn("Fortuna passe en mode sans IA :", (erreur as Error).message),
  );
}

/**
 * Assemble l'application : dépendances → services → controllers → routes.
 * `index.ts` y ajoute ensuite le front compilé (production).
 */
export function creerApp(deps: Partial<Dependances> = {}) {
  const rng = deps.rng ?? creerCryptoRng(randomInt);
  const config: Dependances = {
    rng,
    sessions: new Map(),
    genererId: randomUUID,
    maintenant: Date.now,
    urlPublique: process.env.PUBLIC_URL,
    limites: LIMITES_PAR_DEFAUT,
    croupiere: deps.croupiere ?? croupiereParDefaut(rng),
    ...deps,
  };
  const demarreLe = config.maintenant();

  const sessions = creerSessionService(config);
  const roulette = creerRouletteService(config.rng, museeService);
  const fortuna = creerFortunaService(config.croupiere, museeService, config.maintenant);
  const terminal = creerModuleTerminal(museeService, { urlPublique: config.urlPublique });
  const noterTirage = (c: Context, salle: string) => {
    const session = sessionDe(sessions, c);
    if (session) fortuna.noterTirage(session, salle);
  };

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
        roulette: creerRouletteController(roulette, noterTirage),
        fortuna: creerFortunaController(sessions, fortuna),
      },
      { limites: config.limites, maintenant: config.maintenant, demarreLe },
    ),
  );
  app.notFound(terminal.introuvable);
  // Filet de sécurité : une exception ne fait jamais tomber le serveur ni ne fuit de pile d'appels.
  app.onError((err, c) => {
    console.error("Erreur non gérée :", err);
    return c.json({ erreur: "Erreur interne" }, 500);
  });
  return app;
}
