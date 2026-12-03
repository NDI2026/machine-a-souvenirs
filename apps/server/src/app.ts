import { randomInt, randomUUID } from "node:crypto";
import { Hono } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import { z } from "zod";
import { getOeuvre, getOeuvres, getSalle, getSalles } from "@mas/content";
import { SALLES_ROUE, creerCryptoRng, tirer, type Rng } from "@mas/core";

export interface Session {
  id: string;
  pseudo: string;
  creeeLe: number;
}

export interface Dependances {
  rng: Rng;
  /** Stockage des sessions (en mémoire pour l'instant, SQLite plus tard). */
  sessions: Map<string, Session>;
  genererId: () => string;
  maintenant: () => number;
}

const SessionBody = z.object({
  pseudo: z
    .string()
    .trim()
    .min(1)
    .max(24)
    .regex(/^[\p{L}\p{N} _-]+$/u, "lettres, chiffres, espaces, _ et - uniquement")
    .optional(),
});

const RouletteBody = z.object({
  /** Pari sur une case (réservé au défi All in, accepté mais pas encore utilisé). */
  pari: z.enum(SALLES_ROUE).optional(),
  /** Mise en Chronos (réservée au défi All in, acceptée mais ignorée pour l'instant). */
  mise: z.number().int().min(0).max(1000).optional(),
});

const COOKIE_SESSION = "sid";

export function creerApp(deps: Partial<Dependances> = {}) {
  const { rng, sessions, genererId, maintenant }: Dependances = {
    rng: creerCryptoRng(randomInt),
    sessions: new Map(),
    genererId: randomUUID,
    maintenant: Date.now,
    ...deps,
  };

  const app = new Hono();
  const api = new Hono();

  api.get("/salles", (c) => c.json(getSalles()));

  api.get("/salles/:id", (c) => {
    const salle = getSalle(c.req.param("id"));
    if (!salle) return c.json({ erreur: "Salle introuvable" }, 404);
    return c.json({ ...salle, oeuvres: getOeuvres(salle.id) });
  });

  api.get("/oeuvres/:id", (c) => {
    const oeuvre = getOeuvre(c.req.param("id"));
    if (!oeuvre) return c.json({ erreur: "Œuvre introuvable" }, 404);
    return c.json(oeuvre);
  });

  api.post("/session", async (c) => {
    const corps = SessionBody.safeParse((await lireJson(c.req.raw)) ?? {});
    if (!corps.success) return c.json({ erreur: "Pseudo invalide" }, 400);

    const session: Session = {
      id: genererId(),
      pseudo: corps.data.pseudo ?? "Visiteur anonyme",
      creeeLe: maintenant(),
    };
    sessions.set(session.id, session);
    setCookie(c, COOKIE_SESSION, session.id, {
      httpOnly: true,
      sameSite: "Lax",
      path: "/",
      secure: process.env.NODE_ENV === "production",
      maxAge: 60 * 60 * 24,
    });
    return c.json({ pseudo: session.pseudo }, 201);
  });

  api.get("/me", (c) => {
    const session = sessions.get(getCookie(c, COOKIE_SESSION) ?? "");
    if (!session) return c.json({ erreur: "Pas de session" }, 401);
    return c.json({ pseudo: session.pseudo });
  });

  api.post("/roulette", async (c) => {
    const corps = RouletteBody.safeParse((await lireJson(c.req.raw)) ?? {});
    if (!corps.success) return c.json({ erreur: "Pari ou mise invalide" }, 400);

    // Le serveur décide toujours du résultat : le client ne fait qu'animer.
    const { index, salle } = tirer(rng);
    const infos = getSalle(salle);
    return c.json({ case: index, salle, nom: infos?.nom ?? salle });
  });

  api.notFound((c) => c.json({ erreur: "Route inconnue" }, 404));

  app.route("/api", api);
  return app;
}

/** Lit le corps JSON s'il y en a un (null si vide ou invalide). */
async function lireJson(requete: Request): Promise<unknown> {
  const texte = await requete.text();
  if (!texte) return null;
  try {
    return JSON.parse(texte);
  } catch {
    return Symbol("json-invalide");
  }
}
