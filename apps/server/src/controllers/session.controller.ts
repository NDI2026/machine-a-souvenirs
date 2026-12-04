import type { Context } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import { COOKIE_SESSION, DUREE_SESSION_SECONDES, type Session } from "../models";
import type { SessionService } from "../services/session.service";

/** Pose le cookie de session (httpOnly : jamais lisible par le JavaScript de la page). */
export function poserCookieSession(c: Context, session: Session): void {
  setCookie(c, COOKIE_SESSION, session.id, {
    httpOnly: true,
    sameSite: "Lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: DUREE_SESSION_SECONDES,
  });
}

/** La session du cookie, ou `undefined`. */
export const sessionDe = (sessions: SessionService, c: Context): Session | undefined =>
  sessions.lire(getCookie(c, COOKIE_SESSION));

/** La session du cookie, ou une nouvelle session anonyme (cookie posé). */
export function sessionOuNouvelle(sessions: SessionService, c: Context): Session {
  const existante = sessionDe(sessions, c);
  if (existante) return existante;
  const session = sessions.creer();
  poserCookieSession(c, session);
  return session;
}

export function creerSessionController(sessions: SessionService) {
  return {
    /** POST /api/session : crée une session anonyme et pose le cookie. */
    creer: (c: Context) => {
      poserCookieSession(c, sessions.creer());
      return c.json({ active: true }, 201);
    },

    /** GET /api/me : la session liée au cookie. */
    moi: (c: Context) => {
      if (!sessionDe(sessions, c)) return c.json({ erreur: "Pas de session" }, 401);
      return c.json({ active: true });
    },
  };
}

export type SessionController = ReturnType<typeof creerSessionController>;
