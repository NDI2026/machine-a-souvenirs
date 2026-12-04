import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { adresseClient, creerLimiteDebit } from "./limite-debit.middleware";

function monter(max: number, horloge: { t: number }, clesMax?: number) {
  const app = new Hono();
  app.use("*", creerLimiteDebit({ max, fenetreMs: 60_000, maintenant: () => horloge.t, clesMax }));
  app.get("/", (c) => c.text("ok"));
  return app;
}

const depuis = (ip: string) => ({ headers: { "x-forwarded-for": ip } });

describe("limite de débit", () => {
  it("laisse passer jusqu'à max puis répond 429 avec Retry-After", async () => {
    const horloge = { t: 0 };
    const app = monter(2, horloge);

    const premiere = await app.request("/", depuis("1.1.1.1"));
    expect(premiere.status).toBe(200);
    expect(premiere.headers.get("RateLimit-Remaining")).toBe("1");
    expect((await app.request("/", depuis("1.1.1.1"))).status).toBe(200);

    horloge.t = 20_000;
    const refusee = await app.request("/", depuis("1.1.1.1"));
    expect(refusee.status).toBe(429);
    expect(refusee.headers.get("Retry-After")).toBe("40");
    expect(await refusee.json()).toEqual({ erreur: "Trop de requêtes, réessayez plus tard" });
  });

  it("compte chaque client à part", async () => {
    const app = monter(1, { t: 0 });
    expect((await app.request("/", depuis("1.1.1.1"))).status).toBe(200);
    expect((await app.request("/", depuis("2.2.2.2"))).status).toBe(200);
    expect((await app.request("/", depuis("1.1.1.1"))).status).toBe(429);
  });

  it("repart à zéro à la fenêtre suivante", async () => {
    const horloge = { t: 0 };
    const app = monter(1, horloge);
    await app.request("/", depuis("1.1.1.1"));
    horloge.t = 60_000;
    expect((await app.request("/", depuis("1.1.1.1"))).status).toBe(200);
  });

  it("garde une mémoire bornée face à une foule d'adresses", async () => {
    const horloge = { t: 0 };
    const app = monter(1, horloge, 2);
    await app.request("/", depuis("1.1.1.1"));
    await app.request("/", depuis("2.2.2.2"));
    // Plein, rien d'expiré : le plus ancien (1.1.1.1) est oublié pour faire de la place.
    await app.request("/", depuis("3.3.3.3"));
    expect((await app.request("/", depuis("1.1.1.1"))).status).toBe(200);
    // Plus tard, les compteurs expirés sont purgés d'abord.
    horloge.t = 60_000;
    expect((await app.request("/", depuis("4.4.4.4"))).status).toBe(200);
  });
});

describe("adresse du client", () => {
  const ip = async (headers: Record<string, string>) => {
    const app = new Hono();
    app.get("/", (c) => c.text(adresseClient(c)));
    return (await app.request("/", { headers })).text();
  };

  it("prend la dernière adresse de X-Forwarded-For (celle ajoutée par Heroku)", async () => {
    expect(await ip({ "x-forwarded-for": "6.6.6.6, 1.2.3.4" })).toBe("1.2.3.4");
  });

  it("se rabat sur « inconnu » sans en-tête", async () => {
    expect(await ip({})).toBe("inconnu");
  });
});
