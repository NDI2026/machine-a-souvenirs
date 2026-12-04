import type { Context } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import { COOKIE_SESSION, DUREE_SESSION_SECONDES } from "../models";
import type { SessionService } from "../services/session.service";
import type { EnvCorpsJson } from "../middlewares/corps-json.middleware";

function estMesure(corps: unknown): corps is { poids: unknown } {
  return typeof corps === "object" && corps !== null && "poids" in corps;
}

export function creerSessionController(sessions: SessionService) {
  return {
    /**
     * POST /api/session : ouvre une session anonyme et pose le cookie.
     * Une session encore valide est conservée : la recréer effacerait la progression EROOM
     * (dernier palier servi, dernier poids) et laisserait la page suivante repartir en T0.
     */
    creer: (c: Context) => {
      if (sessions.lire(getCookie(c, COOKIE_SESSION))) return c.json({ active: true }, 200);
      const session = sessions.creer();
      setCookie(c, COOKIE_SESSION, session.id, {
        httpOnly: true,
        sameSite: "Lax",
        path: "/",
        secure: process.env.NODE_ENV === "production",
        maxAge: DUREE_SESSION_SECONDES,
      });
      return c.json({ active: true }, 201);
    },

    /** GET /api/me : la session liée au cookie. */
    moi: (c: Context) => {
      const session = sessions.lire(getCookie(c, COOKIE_SESSION));
      if (!session) return c.json({ erreur: "Pas de session" }, 401);
      return c.json({ active: true });
    },

    /** GET /api/eroom : état des mesures de la session. */
    eroom: (c: Context) => {
      const etat = sessions.lireEroom(getCookie(c, COOKIE_SESSION));
      if (!etat) return c.json({ erreur: "Pas de session" }, 401);
      return c.json(etat);
    },

    /** POST /api/eroom/mesure : enregistre le poids compressé de la page quittée. */
    mesurerEroom: (c: Context<EnvCorpsJson>) => {
      if (!estMesure(c.var.corps)) return c.json({ erreur: "Poids de page invalide" }, 400);
      const { poids } = c.var.corps;
      if (
        typeof poids !== "number" ||
        !Number.isFinite(poids) ||
        poids <= 0 ||
        poids > 10 * 1024 * 1024
      ) {
        return c.json({ erreur: "Poids de page invalide" }, 400);
      }
      const etat = sessions.mesurerEroom(getCookie(c, COOKIE_SESSION), poids);
      if (!etat) return c.json({ erreur: "Pas de session" }, 401);
      return c.json(etat);
    },
  };
}

export type SessionController = ReturnType<typeof creerSessionController>;
