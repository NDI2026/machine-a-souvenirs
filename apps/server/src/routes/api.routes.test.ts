import { describe, expect, it, vi } from "vitest";
import { seqRng } from "@mas/core";
import { creerApp, type Session } from "../app";
import { LIMITES_PAR_DEFAUT } from "../models";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const lire = async (res: Response): Promise<any> => res.json();

const json = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});

describe("API contenu", () => {
  const app = creerApp();

  it("liste les 7 salles", async () => {
    const res = await app.request("/api/salles");
    expect(res.status).toBe(200);
    expect(await res.json()).toHaveLength(7);
  });

  it("compresse le JSON en gzip pour les navigateurs qui l'acceptent (poids EROOM)", async () => {
    const res = await app.request("/api/salles", { headers: { "accept-encoding": "gzip" } });
    expect(res.headers.get("content-encoding")).toBe("gzip");
    const brut = await app.request("/api/salles");
    expect(brut.headers.get("content-encoding")).toBeNull();
  });

  it("renvoie une salle avec ses œuvres", async () => {
    const res = await app.request("/api/salles/espace");
    const salle = await lire(res);
    expect(salle.nom).toBe("Espace");
    expect(salle.oeuvres.length).toBeGreaterThan(0);
  });

  it("renvoie 404 pour une salle inconnue", async () => {
    expect((await app.request("/api/salles/nope")).status).toBe(404);
  });

  it("renvoie une œuvre", async () => {
    const res = await app.request("/api/oeuvres/trou-noir-2019");
    expect((await lire(res)).titre).toMatch(/trou noir/);
  });

  it("renvoie 404 pour une œuvre inconnue ou une route inconnue", async () => {
    expect((await app.request("/api/oeuvres/nope")).status).toBe(404);
    const inconnue = await app.request("/api/nope");
    expect(inconnue.status).toBe(404);
    expect(await inconnue.json()).toEqual({ erreur: "Route inconnue" });
  });
});

describe("API session", () => {
  it("crée une session anonyme et la relit via le cookie", async () => {
    const sessions = new Map<string, Session>();
    const app = creerApp({ sessions, genererId: () => "abc", maintenant: () => 1 });

    const res = await app.request("/api/session", { method: "POST" });
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ active: true });
    expect(res.headers.get("set-cookie")).toMatch(/sid=abc/);
    expect(sessions.get("abc")).toEqual({
      id: "abc",
      creeeLe: 1,
      eroom: { dernierPoids: null, dernierPalier: null, poidsTotal: 0, pages: 0 },
    });

    const me = await app.request("/api/me", { headers: { cookie: "sid=abc" } });
    expect(await me.json()).toEqual({ active: true });
  });

  it("ne garde rien de ce que le client envoie (plus de pseudo)", async () => {
    const sessions = new Map<string, Session>();
    const app = creerApp({ sessions, genererId: () => "abc", maintenant: () => 1 });

    const res = await app.request("/api/session", json({ pseudo: "<script>" }));
    expect(res.status).toBe(201);
    expect(sessions.get("abc")?.eroom).toEqual({
      dernierPoids: null,
      dernierPalier: null,
      poidsTotal: 0,
      pages: 0,
    });
  });

  it("réutilise la session existante sans effacer la progression EROOM", async () => {
    const sessions = new Map<string, Session>();
    const ids = ["premiere", "seconde"];
    const app = creerApp({ sessions, genererId: () => ids.shift()!, maintenant: () => 1 });
    const cookie = "sid=premiere";

    await app.request("/api/session", { method: "POST" });
    await app.request("/api/eroom/mesure", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ poids: 6_000_000 }),
    });

    const res = await app.request("/api/session", { method: "POST", headers: { cookie } });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ active: true });
    expect(res.headers.get("set-cookie")).toBeNull();
    expect([...sessions.keys()]).toEqual(["premiere"]);
    expect(sessions.get("premiere")?.eroom).toMatchObject({ dernierPoids: 6_000_000, pages: 1 });
  });

  it("crée une nouvelle session si le cookie ne correspond à aucune session", async () => {
    const sessions = new Map<string, Session>();
    const app = creerApp({ sessions, genererId: () => "neuve", maintenant: () => 1 });

    const res = await app.request("/api/session", {
      method: "POST",
      headers: { cookie: "sid=inconnue" },
    });
    expect(res.status).toBe(201);
    expect(res.headers.get("set-cookie")).toMatch(/sid=neuve/);
  });

  it("refuse un JSON cassé", async () => {
    const res = await creerApp().request("/api/session", { method: "POST", body: "{oups" });
    expect(res.status).toBe(400);
  });

  it("répond 401 sans session", async () => {
    expect((await creerApp().request("/api/me")).status).toBe(401);
  });

  it("enregistre les poids de page dans la session et valide la mesure", async () => {
    const app = creerApp({ genererId: () => "eroom-session", maintenant: () => 1 });
    const creee = await app.request("/api/session", { method: "POST" });
    const cookie = creee.headers.get("set-cookie")!.split(";")[0]!;

    expect(
      (
        await app.request("/api/eroom", {
          headers: { cookie },
        })
      ).status,
    ).toBe(200);
    const premier = await app.request("/api/eroom/mesure", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ poids: 12_000 }),
    });
    expect(await premier.json()).toEqual({
      dernierPoids: 12_000,
      dernierPalier: null,
      poidsTotal: 12_000,
      pages: 1,
    });

    const second = await app.request("/api/eroom/mesure", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ poids: -1 }),
    });
    expect(second.status).toBe(400);
    for (const numero of [0, 1.5, "1", -3]) {
      const invalide = await app.request("/api/eroom/mesure", {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({ poids: 1_000, numero }),
      });
      expect(invalide.status).toBe(400);
    }

    const sansSession = await app.request("/api/eroom/mesure", json({ poids: 1_000 }));
    expect(sansSession.status).toBe(401);
  });
});

describe("API roulette", () => {
  it("tire la case décidée par le serveur", async () => {
    const app = creerApp({ rng: seqRng([6, 0]) });

    const premier = await (await app.request("/api/roulette", json({}))).json();
    expect(premier).toEqual({ case: 6, salle: "espace", nom: "Espace" });

    const second = await (await app.request("/api/roulette", { method: "POST" })).json();
    expect(second).toEqual({ case: 0, salle: "zero", nom: "Archives Corrompues" });
  });

  it("accepte un pari et une mise valides", async () => {
    const res = await creerApp().request("/api/roulette", json({ pari: "espace", mise: 10 }));
    expect(res.status).toBe(200);
  });

  it("refuse un pari inconnu ou une mise négative", async () => {
    const app = creerApp();
    expect((await app.request("/api/roulette", json({ pari: "mars" }))).status).toBe(400);
    expect((await app.request("/api/roulette", json({ mise: -5 }))).status).toBe(400);
  });
});

describe("API résilience", () => {
  it("répond sur /api/sante avec le temps depuis le démarrage", async () => {
    const horloge = { t: 1_000 };
    const app = creerApp({ maintenant: () => horloge.t });
    horloge.t = 6_500;
    const res = await app.request("/api/sante");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ statut: "ok", depuisSecondes: 5 });
  });

  it("limite la création de sessions (429), mais jamais /api/sante", async () => {
    const app = creerApp({
      limites: {
        ...LIMITES_PAR_DEFAUT,
        api: { max: 3, fenetreMs: 60_000 },
        session: { max: 1, fenetreMs: 60_000 },
      },
    });
    expect((await app.request("/api/session", { method: "POST" })).status).toBe(201);
    expect((await app.request("/api/session", { method: "POST" })).status).toBe(429);
    await app.request("/api/salles");
    expect((await app.request("/api/salles")).status).toBe(429);
    expect((await app.request("/api/sante")).status).toBe(200);
  });

  it("refuse un corps trop volumineux (413)", async () => {
    const res = await creerApp().request("/api/roulette", json({ bourrage: "x".repeat(5_000) }));
    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({ erreur: "Corps trop volumineux" });
  });

  it("transforme une exception en 500 JSON sans détail interne", async () => {
    const panne = () => {
      throw new Error("secret interne");
    };
    const app = creerApp({ rng: panne });
    const erreur = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await app.request("/api/roulette", { method: "POST" });
    expect(res.status).toBe(500);
    expect(await res.text()).not.toMatch(/secret/);
    expect(erreur).toHaveBeenCalled();
    erreur.mockRestore();
  });
});
