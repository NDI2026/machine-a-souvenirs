import { describe, expect, it } from "vitest";
import { creerApp } from "../app";
import { LIMITES_PAR_DEFAUT } from "../models";
import { CONTENU_BRUT } from "@mas/content";

const fichier = CONTENU_BRUT as Array<{ nom: string; oeuvres: unknown[] }>;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const lire = async (res: Response): Promise<any> => res.json();

const JETON = "secret-de-test";
const creer = (jetonAdmin: string | undefined = JETON) => creerApp({ jetonAdmin });

const requete = (methode: string, corps?: unknown, jeton: string | null = JETON): RequestInit => ({
  method: methode,
  headers: {
    "content-type": "application/json",
    ...(jeton === null ? {} : { authorization: `Bearer ${jeton}` }),
  },
  ...(corps === undefined ? {} : { body: JSON.stringify(corps) }),
});

const OEUVRE = {
  nom: "Le vaccin ARN messager",
  image: "vaccin-arn-2020.png",
  annee: 2020,
  statut: "reel",
  pourquoi: "Parce qu'il a été conçu en un temps record.",
  description: "En 2020, une technologie étudiée depuis des décennies protège le monde.",
  quiz: [{ q: "Que signifie ARN ?", choix: ["Acide ribonucléique", "Autre réponse"], bonne: 0 }],
};

describe("catalogue : lecture (contenu de l'équipe, @mas/content)", () => {
  const app = creer();

  it("charge toutes les salles et œuvres du fichier, avec des id stables", async () => {
    const salles = await lire(await app.request("/api/catalogue/salles"));
    expect(salles).toHaveLength(fichier.length);
    expect(salles.map((s: { id: string }) => s.id)).toEqual([
      "espace",
      "loisirs",
      "mobilite",
      "numerique",
      "planete",
      "societe",
      "zero",
    ]);
    const total = fichier.reduce((n, s) => n + s.oeuvres.length, 0);
    expect(salles.flatMap((s: { oeuvres: unknown[] }) => s.oeuvres)).toHaveLength(total);
  });

  it("une œuvre garde ses champs ; « chemin de l'image » devient `image`", async () => {
    const oeuvre = await lire(await app.request("/api/catalogue/oeuvres/trou-noir-2019"));
    expect(oeuvre).toMatchObject({
      id: "trou-noir-2019",
      salle: "espace",
      nom: "La première image d'un trou noir",
      image: "trou-noir-2019.webp",
      annee: 2019,
      statut: "reel",
    });
    expect(oeuvre.quiz).toHaveLength(3);
  });

  it("liste les œuvres d'une salle et renvoie 404 pour l'inconnu", async () => {
    const oeuvres = await lire(await app.request("/api/catalogue/salles/zero/oeuvres"));
    expect(oeuvres.map((o: { id: string }) => o.id)).toContain("nobel-de-la-discorde-2046");
    for (const chemin of [
      "/api/catalogue/salles/nope",
      "/api/catalogue/salles/nope/oeuvres",
      "/api/catalogue/oeuvres/nope",
    ]) {
      expect((await app.request(chemin)).status).toBe(404);
    }
  });

  it("n'altère pas l'API historique du front web", async () => {
    const res = await app.request("/api/oeuvres/trou-noir-2019");
    expect(res.status).toBe(200);
  });
});

describe("catalogue : écritures protégées", () => {
  it("sans ADMIN_TOKEN configuré, toute écriture est refusée (403)", async () => {
    const app = creerApp({ jetonAdmin: undefined });
    const res = await app.request("/api/catalogue/salles", requete("POST", { nom: "Santé" }));
    expect(res.status).toBe(403);
    expect((await app.request("/api/catalogue/salles")).status).toBe(200);
  });

  it("jeton absent ou faux → 401, sans rien modifier", async () => {
    const app = creer();
    for (const jeton of [null, "mauvais", ""]) {
      const res = await app.request(
        "/api/catalogue/salles/espace",
        requete("DELETE", undefined, jeton),
      );
      expect(res.status).toBe(401);
      expect(res.headers.get("www-authenticate")).toMatch(/Bearer/);
    }
    expect((await app.request("/api/catalogue/salles/espace")).status).toBe(200);
  });

  it("les écritures sont limitées en débit", async () => {
    const app = creerApp({
      jetonAdmin: JETON,
      limites: { ...LIMITES_PAR_DEFAUT, catalogue: { max: 1, fenetreMs: 60_000 } },
    });
    const patch = () =>
      app.request("/api/catalogue/salles/espace", requete("PATCH", { nom: "Cosmos" }));
    expect((await patch()).status).toBe(200);
    expect((await patch()).status).toBe(429);
  });

  it("refuse un corps trop volumineux (413)", async () => {
    const app = creer();
    const enorme = { nom: "x", oeuvres: [], bourrage: "a".repeat(200 * 1024) };
    const res = await app.request("/api/catalogue/salles", requete("POST", enorme));
    expect(res.status).toBe(413);
  });
});

describe("catalogue : CRUD des salles", () => {
  it("crée, lit, renomme, remplace puis supprime une salle", async () => {
    const app = creer();
    const cree = await app.request(
      "/api/catalogue/salles",
      requete("POST", { nom: "Santé & Médecine", oeuvres: [OEUVRE] }),
    );
    expect(cree.status).toBe(201);
    expect(await lire(cree)).toMatchObject({
      id: "sante-medecine",
      oeuvres: [{ id: "vaccin-arn-2020", salle: "sante-medecine" }],
    });

    const renommee = await app.request(
      "/api/catalogue/salles/sante-medecine",
      requete("PATCH", { nom: "Santé" }),
    );
    expect((await lire(renommee)).nom).toBe("Santé");

    const remplacee = await app.request(
      "/api/catalogue/salles/sante-medecine",
      requete("PUT", { nom: "Santé", oeuvres: [] }),
    );
    expect((await lire(remplacee)).oeuvres).toEqual([]);
    // L'œuvre retirée par le PUT a disparu de l'index.
    expect((await app.request("/api/catalogue/oeuvres/vaccin-arn-2020")).status).toBe(404);

    const supprimee = await app.request("/api/catalogue/salles/sante-medecine", requete("DELETE"));
    expect(supprimee.status).toBe(200);
    expect((await app.request("/api/catalogue/salles/sante-medecine")).status).toBe(404);
  });

  it("supprimer une salle supprime ses œuvres", async () => {
    const app = creer();
    await app.request("/api/catalogue/salles/espace", requete("DELETE"));
    expect((await app.request("/api/catalogue/oeuvres/trou-noir-2019")).status).toBe(404);
  });

  it("valide le corps et explique l'erreur (400)", async () => {
    const app = creer();
    const res = await app.request(
      "/api/catalogue/salles",
      requete("POST", { nom: "Test", oeuvres: [{ ...OEUVRE, annee: 1990, image: "../x.png" }] }),
    );
    expect(res.status).toBe(400);
    const { details } = await lire(res);
    expect(details.join(" ")).toMatch(/oeuvres\.0\.annee/);
    expect(details.join(" ")).toMatch(/oeuvres\.0\.image/);

    const mauvaisJson = await app.request("/api/catalogue/salles", {
      ...requete("POST"),
      body: "{pas du json",
    });
    expect(mauvaisJson.status).toBe(400);
  });

  it("refuse les doublons et les changements d'id (409)", async () => {
    const app = creer();
    const statut = async (chemin: string, init: RequestInit) =>
      (await app.request(chemin, init)).status;
    expect(await statut("/api/catalogue/salles", requete("POST", { nom: "Espace" }))).toBe(409);
    expect(
      await statut(
        "/api/catalogue/salles",
        requete("POST", { nom: "Autre", oeuvres: [{ ...OEUVRE, id: "trou-noir-2019" }] }),
      ),
    ).toBe(409);
    expect(
      await statut(
        "/api/catalogue/salles",
        requete("POST", { nom: "Doublon", oeuvres: [OEUVRE, OEUVRE] }),
      ),
    ).toBe(409);
    expect(
      await statut("/api/catalogue/salles/espace", requete("PUT", { id: "cosmos", nom: "Espace" })),
    ).toBe(409);
    expect(await statut("/api/catalogue/salles", requete("POST", { nom: "!!!" }))).toBe(409);
  });

  it("PUT et PATCH sur une salle inconnue → 404", async () => {
    const app = creer();
    expect(
      (await app.request("/api/catalogue/salles/nope", requete("PUT", { nom: "X" }))).status,
    ).toBe(404);
    expect(
      (await app.request("/api/catalogue/salles/nope", requete("PATCH", { nom: "X" }))).status,
    ).toBe(404);
    expect((await app.request("/api/catalogue/salles/nope", requete("DELETE"))).status).toBe(404);
  });
});

describe("catalogue : CRUD des œuvres", () => {
  it("ajoute une œuvre à une salle, la remplace puis la supprime", async () => {
    const app = creer();
    const cree = await app.request("/api/catalogue/salles/espace/oeuvres", requete("POST", OEUVRE));
    expect(cree.status).toBe(201);
    expect(await lire(cree)).toMatchObject({ id: "vaccin-arn-2020", salle: "espace" });

    const remplacee = await app.request(
      "/api/catalogue/oeuvres/vaccin-arn-2020",
      requete("PUT", { ...OEUVRE, nom: "ARN messager" }),
    );
    expect(await lire(remplacee)).toMatchObject({ id: "vaccin-arn-2020", nom: "ARN messager" });

    expect(
      (await app.request("/api/catalogue/oeuvres/vaccin-arn-2020", requete("DELETE"))).status,
    ).toBe(200);
    expect((await app.request("/api/catalogue/oeuvres/vaccin-arn-2020")).status).toBe(404);
  });

  it("refuse une œuvre en double, une salle inconnue ou un id modifié", async () => {
    const app = creer();
    const post = (chemin: string, corps: unknown) => app.request(chemin, requete("POST", corps));
    expect(
      (await post("/api/catalogue/salles/espace/oeuvres", { ...OEUVRE, image: "dart-2022.png" }))
        .status,
    ).toBe(409);
    expect((await post("/api/catalogue/salles/nope/oeuvres", OEUVRE)).status).toBe(404);
    const put = await app.request(
      "/api/catalogue/oeuvres/dart-2022",
      requete("PUT", { ...OEUVRE, id: "autre" }),
    );
    expect(put.status).toBe(409);
    expect((await app.request("/api/catalogue/oeuvres/nope", requete("PUT", OEUVRE))).status).toBe(
      404,
    );
    expect((await app.request("/api/catalogue/oeuvres/nope", requete("DELETE"))).status).toBe(404);
  });

  it("un quiz dont la bonne réponse n'existe pas est refusé", async () => {
    const app = creer();
    const res = await app.request(
      "/api/catalogue/salles/espace/oeuvres",
      requete("POST", { ...OEUVRE, quiz: [{ q: "?", choix: ["a", "b"], bonne: 5 }] }),
    );
    expect(res.status).toBe(400);
  });

  it("les données renvoyées sont des copies : les modifier ne change pas le catalogue", async () => {
    const app = creer();
    const salles = await lire(await app.request("/api/catalogue/salles"));
    salles[0].nom = "modifié";
    expect((await lire(await app.request("/api/catalogue/salles/espace"))).nom).toBe("Espace");
  });
});
