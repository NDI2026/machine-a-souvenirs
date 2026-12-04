import { describe, expect, it } from "vitest";
import { Hono } from "hono";
import { getOeuvres, getSalles } from "@mas/content";
import { COLONNES, largeur, sansAnsi } from "@mas/core/ascii";
import { creerApp } from "../../app";
import { museeService } from "../../services/musee.service";
import { creerModuleTerminal } from "../index";

const routesSeules = (urlPublique: string) =>
  new Hono().route("/", creerModuleTerminal(museeService, { urlPublique }).routes);

const CURL = { "user-agent": "curl/8.5.0", accept: "*/*" };
const NAVIGATEUR = { "user-agent": "Mozilla/5.0", accept: "text/html,application/xhtml+xml" };
const BASE = "https://musee.test";

const app = creerApp({ urlPublique: BASE });
const lireEnCurl = (chemin: string) => app.request(chemin, { headers: CURL });

/** Toutes les pages de la version terminal : écrans fixes, chaque salle, chaque œuvre, une 404. */
const TOUTES_LES_PAGES = [
  "/",
  "/plan",
  "/?nocolor",
  "/inconnue",
  ...getSalles().map((s) => `/salle/${s.id}`),
  ...getSalles().flatMap((s) => getOeuvres(s.id).map((o) => `/oeuvre/${o.id}`)),
];

describe("Navigateur → front, curl → texte, API inchangée", () => {
  // Même scénario que tests/terminalMiddleware.test.js du dépôt cURL_me.
  const appAvecFront = creerApp({ urlPublique: BASE });
  appAvecFront.get("/", (c) => c.html("<html>Frontend 3D</html>"));

  it("curl reçoit la version terminal en text/plain", async () => {
    const res = await appAvecFront.request("/", { headers: CURL });
    expect(res.headers.get("content-type")).toMatch(/^text\/plain; charset=utf-8/i);
    expect(res.headers.get("vary")).toMatch(/User-Agent/i);
    expect(res.headers.get("vary")).toMatch(/Accept/i);
    expect(await res.text()).toContain("M A C H I N E");
  });

  it("le navigateur continue vers le front 3D", async () => {
    const res = await appAvecFront.request("/", { headers: NAVIGATEUR });
    expect(await res.text()).toBe("<html>Frontend 3D</html>");
    expect(res.headers.get("content-type")).toMatch(/^text\/html/);
  });

  it("l'API reste en JSON, sans Vary, même pour curl", async () => {
    const res = await appAvecFront.request("/api/salles", { headers: CURL });
    expect(res.headers.get("content-type")).toMatch(/json/);
    expect(res.headers.get("vary")).toBeNull();
  });

  it("une page inconnue reste un simple 404 pour le navigateur", async () => {
    const res = await appAvecFront.request("/nulle-part", { headers: NAVIGATEUR });
    expect(res.status).toBe(404);
    expect(await res.text()).toBe("404 Not Found");
  });
});

describe("règles du défi sur toutes les pages", () => {
  it.each(TOUTES_LES_PAGES)("%s : texte brut, sans HTML, ≤ 80 colonnes", async (chemin) => {
    const res = await lireEnCurl(chemin);
    const texte = await res.text();
    expect(res.headers.get("content-type")).toMatch(/^text\/plain/);
    expect(texte).not.toMatch(/<\/?[a-z][^>]*>/i);
    for (const ligne of texte.split("\n")) expect(largeur(ligne)).toBeLessThanOrEqual(COLONNES);
  });
});

describe("écrans", () => {
  it("l'accueil donne le nom, le propos et des commandes copiables", async () => {
    const texte = sansAnsi(await (await lireEnCurl("/")).text());
    expect(texte).toContain("le musée des réussites de l'Humanité");
    expect(texte).toContain(`curl -sL ${BASE}/plan`);
    expect(texte).toContain(`curl -sL ${BASE}/salle/espace`);
    expect(texte).toContain("? ? ?");
    expect(texte).not.toContain("Archives Corrompues");
  });

  it("le plan place toutes les salles publiques autour de la roulette", async () => {
    const texte = sansAnsi(await (await lireEnCurl("/plan")).text());
    expect(texte).toContain("ROULETTE");
    for (const salle of getSalles().filter((s) => !s.secrete)) {
      expect(texte.replace(/\s+/g, " ")).toContain(salle.nom.split(" ")[0]);
    }
  });

  it("une salle liste ses œuvres avec la commande pour les lire", async () => {
    const texte = sansAnsi(await (await lireEnCurl("/salle/espace")).text());
    expect(texte).toContain("SALLE · ESPACE");
    expect(texte).toContain(`curl -sL ${BASE}/oeuvre/trou-noir-2019`);
  });

  it("une œuvre affiche sa fiche et sa carte", async () => {
    const texte = sansAnsi(await (await lireEnCurl("/oeuvre/trou-noir-2019")).text());
    expect(texte).toContain("LA PREMIÈRE IMAGE D'UN TROU NOIR");
    expect(texte).toContain("POURQUOI C'EST UNE RÉUSSITE");
    expect(texte).toMatch(/CARTE · LÉGENDAIRE/);
    expect(texte).toMatch(/Impact +█+/);
  });

  it("une salle ou une œuvre inconnue renvoie une 404 texte", async () => {
    for (const chemin of ["/salle/nope", "/oeuvre/nope", "/inconnue"]) {
      const res = await lireEnCurl(chemin);
      expect(res.status).toBe(404);
      expect(await res.text()).toContain("LA BILLE EST SORTIE DU CYLINDRE");
    }
  });

  it("?nocolor retire tous les codes couleur", async () => {
    const avec = await (await lireEnCurl("/")).text();
    const sans = await (await lireEnCurl("/?nocolor")).text();
    expect(avec).not.toBe(sansAnsi(avec));
    expect(sans).toBe(sansAnsi(sans));
  });

  it("sans URL publique, les commandes utilisent l'adresse de la requête", async () => {
    const appLocale = routesSeules("  ");
    const res = await appLocale.request("http://localhost:3000/", { headers: CURL });
    expect(await res.text()).toContain("curl -sL http://localhost:3000/plan");
  });

  it("retire la barre finale de l'URL publique", async () => {
    const appSlash = routesSeules(`${BASE}//`);
    const texte = await (await appSlash.request("/", { headers: CURL })).text();
    expect(texte).toContain(`${BASE}/plan`);
    expect(texte).not.toContain(`${BASE}//plan`);
  });

  it("avec une URL très longue, la description passe au-dessus et tout tient en 80 colonnes", async () => {
    const longue = `https://${"tres-".repeat(4)}long.example.org`; // 44 caractères
    const appLongue = routesSeules(longue);
    const texte = sansAnsi(await (await appLongue.request("/", { headers: CURL })).text());
    const lignes = texte.split("\n");
    const indice = lignes.findIndex((l) => l.trim() === "le plan de la rotonde");
    expect(lignes[indice + 1]?.trim()).toBe(`curl -sL ${longue}/plan`);
    for (const ligne of lignes) expect(largeur(ligne)).toBeLessThanOrEqual(COLONNES);
  });
});
