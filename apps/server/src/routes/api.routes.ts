import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { getCookie } from "hono/cookie";
import { REPONSE_MAX } from "@mas/core/fortuna";
import type { FortunaController } from "../controllers/fortuna.controller";
import type { OeuvresController } from "../controllers/oeuvres.controller";
import type { RouletteController } from "../controllers/roulette.controller";
import type { SallesController } from "../controllers/salles.controller";
import type { SessionController } from "../controllers/session.controller";
import { corpsJson, type EnvCorpsJson } from "../middlewares/corps-json.middleware";
import { adresseClient, creerLimiteDebit } from "../middlewares/limite-debit.middleware";
import type { Limites, RegleDebit } from "../models/limites.model";
import { COOKIE_SESSION } from "../models/session.model";

export interface ControllersApi {
  salles: SallesController;
  oeuvres: OeuvresController;
  session: SessionController;
  roulette: RouletteController;
  fortuna: FortunaController;
}

export interface OptionsApi {
  limites: Limites;
  maintenant: () => number;
  demarreLe: number;
}

/** API JSON utilisée par le front 3D (montée sur /api). */
export function creerRoutesApi(
  { salles, oeuvres, session, roulette, fortuna }: ControllersApi,
  { limites, maintenant, demarreLe }: OptionsApi,
) {
  const api = new Hono<EnvCorpsJson>();
  const limite = (regle: RegleDebit) => creerLimiteDebit({ ...regle, maintenant });
  // Le corps est refusé (413) avant d'être lu en entier s'il dépasse la limite.
  const limiteCorps = bodyLimit({
    maxSize: limites.corpsMaxOctets,
    onError: (c) => c.json({ erreur: "Corps trop volumineux" }, 413),
  });

  // Appels à l'IA de Fortuna : limités par adresse IP et par session.
  const limiteIaIp = limite(limites.fortunaIp);
  const limiteIaSession = creerLimiteDebit({
    ...limites.fortunaSession,
    maintenant,
    cle: (c) => getCookie(c, COOKIE_SESSION) ?? adresseClient(c),
  });
  const limiteCorpsReponse = bodyLimit({
    maxSize: limites.reponseMaxOctets,
    onError: (c) =>
      c.json(
        {
          erreur: `Votre réponse dépasse ${REPONSE_MAX} caractères : raccourcissez-la un peu.`,
          code: "trop_longue",
          limite: REPONSE_MAX,
        },
        413,
      ),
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

  api.post("/roulette", limite(limites.roulette), limiteCorps, corpsJson, roulette.tirer);

  // Défi All in : suivi de visite et question de retour de Fortuna.
  api.post("/visite/entree", limite(limites.session), limiteCorps, corpsJson, fortuna.entrer);
  api.post("/visite/sortie", limiteIaIp, limiteIaSession, fortuna.sortir);
  api.get("/fortuna/question", fortuna.question);
  api.post(
    "/fortuna/reponse",
    limiteIaIp,
    limiteIaSession,
    limiteCorpsReponse,
    corpsJson,
    fortuna.repondre,
  );

  // Un `notFound` de sous-application est ignoré par Hono une fois montée : route attrape-tout.
  api.all("*", (c) => c.json({ erreur: "Route inconnue" }, 404));
  return api;
}
