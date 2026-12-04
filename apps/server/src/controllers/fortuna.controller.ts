import type { Context } from "hono";
import { REPONSE_MAX } from "@mas/core/fortuna";
import type { EnvCorpsJson } from "../middlewares/corps-json.middleware";
import { CorpsReponseSchema, EntreeSalleSchema } from "../models";
import type { FortunaService } from "../services/fortuna.service";
import type { SessionService } from "../services/session.service";
import { sessionDe, sessionOuNouvelle } from "./session.controller";

/**
 * Suivi de visite et question de retour de Fortuna (défi All in).
 * Ces routes sont la seule porte d'entrée : web, curl et MCP passent tous par elles.
 */
export function creerFortunaController(sessions: SessionService, fortuna: FortunaService) {
  return {
    /** POST /api/visite/entree { salleId } : le visiteur entre dans une salle. */
    entrer: (c: Context<EnvCorpsJson>) => {
      const corps = EntreeSalleSchema.safeParse(c.var.corps);
      if (!corps.success) return c.json({ erreur: "Salle invalide" }, 400);
      if (!fortuna.entrer(sessionOuNouvelle(sessions, c), corps.data.salleId)) {
        return c.json({ erreur: "Salle introuvable" }, 404);
      }
      return c.body(null, 204);
    },

    /** POST /api/visite/sortie : retour au hall, avec la question de retour s'il y en a une. */
    sortir: async (c: Context) => {
      const session = sessionDe(sessions, c);
      const question = session ? await fortuna.sortir(session) : null;
      return question ? c.json(question) : c.body(null, 204);
    },

    /** GET /api/fortuna/question : la question de retour en attente, ou 204. */
    question: (c: Context) => {
      const session = sessionDe(sessions, c);
      const question = session ? fortuna.question(session) : null;
      return question ? c.json(question) : c.body(null, 204);
    },

    /** POST /api/fortuna/reponse { texte } : le verdict de Fortuna. */
    repondre: async (c: Context<EnvCorpsJson>) => {
      const session = sessionDe(sessions, c);
      const corps = CorpsReponseSchema.safeParse(c.var.corps);
      if (!corps.success) return c.json({ erreur: "Corps invalide" }, 400);
      const resultat = session
        ? await fortuna.repondre(session, corps.data.texte)
        : ({ type: "sans_question" } as const);
      if (resultat.type === "sans_question") {
        return c.json({ erreur: "Aucune question en attente", code: "sans_question" }, 409);
      }
      if (resultat.type === "refus") {
        return c.json(
          { erreur: resultat.message, code: resultat.erreur, limite: REPONSE_MAX },
          400,
        );
      }
      return c.json(resultat.verdict);
    },
  };
}

export type FortunaController = ReturnType<typeof creerFortunaController>;
