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

/** Toutes les pages de la version terminal : le hall, chaque salle, chaque œuvre, une 404. */
const TOUTES_LES_PAGES = [
  "/",
  "/?nocolor",
  "/inconnue",
  ...getSalles().map((s) => `/salle/${s.id}`),
  ...getSalles().flatMap((s) => getOeuvres(s.id).map((o) => `/salle/${s.id}?oeuvre=${o.id}`)),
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

  it("même adresse que le site : une œuvre est /salle/<id>?oeuvre=<id>, pour les deux clients", async () => {
    const appSalle = creerApp({ urlPublique: BASE });
    appSalle.get("/salle/:id", (c) => c.html("<html>Salle 3D</html>"));
    const chemin = "/salle/espace?oeuvre=trou-noir-2019";
    const navigateur = await appSalle.request(chemin, { headers: NAVIGATEUR });
    expect(await navigateur.text()).toBe("<html>Salle 3D</html>");
    const terminal = sansAnsi(await (await appSalle.request(chemin, { headers: CURL })).text());
    expect(terminal).toContain("LA PREMIÈRE IMAGE D'UN TROU NOIR");
  });

  it("les anciennes adresses propres au terminal n'existent plus", async () => {
    for (const chemin of ["/plan", "/oeuvre/trou-noir-2019", "/roulette", "/roulette/live"]) {
      expect((await appAvecFront.request(chemin, { headers: CURL })).status).toBe(404);
    }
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
    expect(texte).toContain(`curl -sL ${BASE}/salle/espace`);
    expect(texte).toContain(`curl -sL "${BASE}/salle/espace?oeuvre=trou-noir-2019"`);
    expect(texte).toContain(`curl -sL "${BASE}/?roulette"`);
    expect(texte).toContain(`curl -sL -d pari=espace ${BASE}`);
    expect(texte).toContain("? ? ?");
    expect(texte).not.toContain("Archives Corrompues");
  });

  it("l'accueil est le hall : la rotonde, chaque salle publique avec son adresse", async () => {
    const texte = sansAnsi(await (await lireEnCurl("/")).text());
    expect(texte).toContain("ROULETTE");
    expect(texte).toContain("/?roulette");
    for (const salle of getSalles()) {
      if (salle.secrete) expect(texte).not.toContain(`/salle/${salle.id}`);
      else expect(texte).toContain(`/salle/${salle.id}`);
    }
  });

  it("une salle liste ses œuvres avec leur adresse sur le site", async () => {
    const texte = sansAnsi(await (await lireEnCurl("/salle/espace")).text());
    expect(texte).toContain("SALLE · ESPACE");
    expect(texte).toContain(`curl -sL "${BASE}/salle/espace?oeuvre=trou-noir-2019"`);
  });

  it("/salle/<id>?oeuvre=<id> affiche la fiche, la carte et l'œuvre suivante", async () => {
    const [premiere, seconde] = getOeuvres("espace");
    const texte = sansAnsi(await (await lireEnCurl(`/salle/espace?oeuvre=${premiere!.id}`)).text());
    expect(texte).toContain("POURQUOI C'EST UNE RÉUSSITE");
    expect(texte).toMatch(/CARTE · /);
    expect(texte).toMatch(/Impact +█+/);
    expect(texte).toContain(`/salle/espace?oeuvre=${seconde!.id}`);
    expect(texte).toContain("œuvre suivante");
  });

  it("une salle, une œuvre inconnue ou l'œuvre d'une autre salle renvoie une 404 texte", async () => {
    const ailleurs = getOeuvres("planete")[0]!.id;
    for (const chemin of [
      "/salle/nope",
      "/salle/espace?oeuvre=nope",
      `/salle/espace?oeuvre=${ailleurs}`,
      "/inconnue",
    ]) {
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
    expect(await res.text()).toContain("curl -sL http://localhost:3000/salle/espace");
  });

  it("retire la barre finale de l'URL publique", async () => {
    const appSlash = routesSeules(`${BASE}//`);
    const texte = await (await appSlash.request("/", { headers: CURL })).text();
    expect(texte).toContain(`${BASE}/salle/espace`);
    expect(texte).not.toContain(`${BASE}//`);
  });

  it("avec une URL très longue, la description passe au-dessus et tout tient en 80 colonnes", async () => {
    const longue = `https://${"tres-".repeat(4)}long.example.org`; // 44 caractères
    const appLongue = routesSeules(longue);
    const texte = sansAnsi(await (await appLongue.request("/", { headers: CURL })).text());
    const lignes = texte.split("\n");
    const indice = lignes.findIndex((l) => l.trim() === "visiter une salle");
    expect(lignes[indice + 1]?.trim()).toBe(`curl -sL ${longue}/salle/espace`);
    // Trop longue pour une ligne : même URL, recollée par curl -G.
    const oeuvre = lignes.findIndex((l) => l.trim() === "lire une œuvre et sa carte");
    expect(lignes[oeuvre + 1]?.trim()).toBe(`curl -sLG ${longue}/salle/espace \\`);
    expect(lignes[oeuvre + 2]?.trim()).toBe("-d oeuvre=trou-noir-2019");
    for (const ligne of lignes) expect(largeur(ligne)).toBeLessThanOrEqual(COLONNES);
  });
});
