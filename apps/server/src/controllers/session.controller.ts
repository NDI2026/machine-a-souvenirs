import type { Context } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import type { EnvCorpsJson } from "../middlewares/corps-json.middleware";
import { COOKIE_SESSION, CreationSessionSchema, DUREE_SESSION_SECONDES } from "../models";
import type { SessionService } from "../services/session.service";

export function creerSessionController(sessions: SessionService) {
  return {
    /** POST /api/session : crée une session anonyme et pose le cookie. */
    creer: (c: Context<EnvCorpsJson>) => {
      const corps = CreationSessionSchema.safeParse(c.var.corps);
      if (!corps.success) return c.json({ erreur: "Pseudo invalide" }, 400);

      const session = sessions.creer(corps.data.pseudo);
      setCookie(c, COOKIE_SESSION, session.id, {
        httpOnly: true,
        sameSite: "Lax",
        path: "/",
        secure: process.env.NODE_ENV === "production",
        maxAge: DUREE_SESSION_SECONDES,
      });
      return c.json({ pseudo: session.pseudo }, 201);
    },

    /** GET /api/me : la session liée au cookie. */
    moi: (c: Context) => {
      const session = sessions.lire(getCookie(c, COOKIE_SESSION));
      if (!session) return c.json({ erreur: "Pas de session" }, 401);
      return c.json({ pseudo: session.pseudo });
    },
  };
}

export type SessionController = ReturnType<typeof creerSessionController>;
