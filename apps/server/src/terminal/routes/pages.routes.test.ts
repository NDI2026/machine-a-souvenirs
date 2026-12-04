import { describe, expect, it } from "vitest";
import { Hono } from "hono";
import { ROUE, seqRng } from "@mas/core";
import { COLONNES, largeur, sansAnsi } from "@mas/core/ascii";
import { creerApp } from "../../app";
import { museeTerminalService } from "../../services/crud_salle";
import { creerModuleTerminal } from "../index";
import { creerQuizIaStatique } from "../services/quiz-ia.service";

const routesSeules = (urlPublique: string, rng = seqRng([ROUE.indexOf("espace")])) =>
  new Hono().route("/", creerModuleTerminal(museeTerminalService, { urlPublique, rng }).routes);

const CURL = { "user-agent": "curl/8.5.0", accept: "*/*" };
const NAVIGATEUR = { "user-agent": "Mozilla/5.0", accept: "text/html,application/xhtml+xml" };
const BASE = "https://musee.test";

const ESC = String.fromCodePoint(27);
const RE_CONTROLE = new RegExp(`${ESC}\\[[0-9;?]*[A-Za-z]`, "g");
const sansControles = (texte: string) =>
  sansAnsi(texte.replace(RE_CONTROLE, "").replace(/\r/g, "\n"));

const app = creerApp({ urlPublique: BASE, rng: seqRng([ROUE.indexOf("espace")]) });
const lireEnCurl = (chemin: string, headers: Record<string, string> = CURL) =>
  app.request(chemin, { headers });

/** Toutes les pages statiques de la version terminal : accueil, plan, 7 salles, 37 œuvres, 404. */
const TOUTES_LES_PAGES = [
  "/",
  "/plan",
  "/?nocolor",
  "/inconnue",
  ...museeTerminalService.listerSalles().map((s) => `/salle/${s.id}`),
  ...museeTerminalService
    .listerSalles()
    .flatMap((s) => museeTerminalService.oeuvresDeSalle(s.id).map((o) => `/salle/${s.id}/${o.id}`)),
];

describe("Navigateur → front, curl → texte, API inchangée", () => {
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

describe("écrans et parcours", () => {
  it("l'accueil donne le nom, le propos et propose /jouer et /plan", async () => {
    const texte = sansAnsi(await (await lireEnCurl("/")).text());
    expect(texte).toContain("le musée des réussites de l'Humanité");
    expect(texte).toContain(`curl -sL --max-time 10 ${BASE}/jouer`);
    expect(texte).toContain(`curl -sL --max-time 10 ${BASE}/plan`);
    expect(texte).toContain("? ? ?");
    expect(texte).not.toContain("Archives Corrompues");
  });

  it("le plan place toutes les salles publiques autour de la roulette et affiche toutes les URL", async () => {
    const texte = sansAnsi(await (await lireEnCurl("/plan")).text());
    expect(texte).toContain("ROULETTE");
    for (const salle of museeTerminalService.listerSalles().filter((s) => !s.secrete)) {
      expect(texte.replace(/\s+/g, " ")).toContain(salle.nom.split(" ")[0]);
      expect(texte).toContain(`curl -sL --max-time 10 ${BASE}/salle/${salle.id}`);
    }
  });

  it("une salle (issue de data/salle.json) liste ses œuvres avec résumé et commande curl + /rejouer", async () => {
    const texte = sansAnsi(await (await lireEnCurl("/salle/espace")).text());
    expect(texte).toContain("SALLE · ESPACE");
    expect(texte).toContain("La première image d'un trou noir");
    expect(texte).toContain(`curl -sL --max-time 10 ${BASE}/salle/espace/trou-noir-2019`);
    expect(texte).toContain(`curl -sL --max-time 10 ${BASE}/rejouer`);

    // Résolution souple par nom avec accents
    const parNom = sansAnsi(await (await lireEnCurl("/salle/Société")).text());
    expect(parNom).toContain("SALLE · SOCIÉTÉ");
  });

  it("une œuvre affiche son explication, son illustration ASCII, sa carte, son crédit et les liens retour + /rejouer", async () => {
    const texte = sansAnsi(await (await lireEnCurl("/salle/espace/trou-noir-2019")).text());
    expect(texte).toContain("LA PREMIÈRE IMAGE D'UN TROU NOIR");
    expect(texte).toContain("M87* · ANNEAU EHT");
    expect(texte).toContain("POURQUOI C'EST UNE RÉUSSITE");
    expect(texte).toMatch(/CARTE · LÉGENDAIRE/);
    expect(texte).toMatch(/Impact +█+/);
    expect(texte).toContain("Crédit : Event Horizon Telescope");
    expect(texte).toContain(`curl -sL --max-time 10 ${BASE}/salle/espace`);
    expect(texte).toContain(`curl -sL --max-time 10 ${BASE}/rejouer`);
  });

  it("une salle ou une œuvre inconnue (ou hors salle) renvoie une 404 texte", async () => {
    for (const chemin of [
      "/salle/nope",
      "/salle/espace/nope",
      "/salle/espace/rust-1-0-2015",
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
    expect(await res.text()).toContain("curl -sL --max-time 10 http://localhost:3000/plan");
  });

  it("retire la barre finale de l'URL publique", async () => {
    const appSlash = routesSeules(`${BASE}//`);
    const texte = await (await appSlash.request("/", { headers: CURL })).text();
    expect(texte).toContain(`${BASE}/plan`);
    expect(texte).not.toContain(`${BASE}//plan`);
  });

  it("avec une URL très longue, tout reste copiable et ≤ 80 colonnes", async () => {
    const longue = `https://${"tres-".repeat(4)}long.example.org`; // 44 caractères
    const appLongue = routesSeules(longue);
    const texte = sansAnsi(await (await appLongue.request("/plan", { headers: CURL })).text());
    expect(texte).toContain(`${longue}/salle/espace`);
    for (const ligne of texte.split("\n")) expect(largeur(ligne)).toBeLessThanOrEqual(COLONNES);
  });

  it(
    "/jouer diffuse l'animation roulette puis téléporte dans une salle avec résumé et commandes œuvres",
    { timeout: 10000 },
    async () => {
      const appTest = creerApp({ urlPublique: BASE, rng: seqRng([ROUE.indexOf("espace")]) });
      const res = await appTest.request("/jouer", { headers: CURL });
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toMatch(/^text\/plain/);
      const texte = sansControles(await res.text());
      expect(texte).toContain("ROULETTE DE LA MACHINE À SOUVENIRS");
      expect(texte).toContain("Direction : Espace !");
      expect(texte).toContain("SALLE · ESPACE");
      expect(texte).toContain("Téléportation réussie !");
      expect(texte).toContain(`${BASE}/salle/espace/trou-noir-2019`);
      for (const ligne of texte.split("\n")) {
        expect(largeur(ligne)).toBeLessThanOrEqual(COLONNES);
      }
    },
  );

  it("/rejouer informe si aucune salle n'a encore été visitée", async () => {
    const appTest = routesSeules(BASE);
    const res = await appTest.request("/rejouer", {
      headers: { ...CURL, "x-forwarded-for": "10.0.0.99" },
    });
    const texte = sansAnsi(await res.text());
    expect(texte).toContain("Aucune salle visitée récemment");
    expect(texte).toContain(`${BASE}/jouer`);
    expect(texte).toContain(`${BASE}/plan`);
  });

  it(
    "/rejouer pose une question sur la dernière salle visitée, contrôle la réponse et redirige vers la roulette",
    { timeout: 10000 },
    async () => {
      const appTest = routesSeules(BASE, seqRng([ROUE.indexOf("planete")]));
      const headers = { ...CURL, "x-forwarded-for": "10.0.0.42" };

      // 1. L'utilisateur visite la salle espace
      const resSalle = await appTest.request("/salle/espace", { headers });
      expect(resSalle.status).toBe(200);

      // 2. L'utilisateur va sur /rejouer -> reçoit une question sur Espace
      const resQuestion = await appTest.request("/rejouer", { headers });
      expect(resQuestion.status).toBe(200);
      const texteQuestion = sansControles(await resQuestion.text());
      expect(texteQuestion).toContain("Salle visitée : Espace");
      expect(texteQuestion).toContain("/rejouer?reponse=VOTRE_REPONSE");

      // 3. Mauvaise réponse -> refus + retour salle / réessayer
      const resMauvaise = await appTest.request("/rejouer?reponse=mauvaise", { headers });
      expect(resMauvaise.status).toBe(200);
      const texteMauvaise = sansControles(await resMauvaise.text());
      expect(texteMauvaise).toContain("RÉPONSE INCORRECTE");
      expect(texteMauvaise).toContain(`${BASE}/salle/espace`);

      // 4. Bonne réponse -> autorisation + redirection roulette vers Planète
      const resValide = await appTest.request("/rejouer?reponse=m87%20mars%20dimorphos%20artemis", {
        headers,
      });
      expect(resValide.status).toBe(200);
      const texteValide = sansControles(await resValide.text());
      expect(texteValide).toContain("ROULETTE AUTORISÉE");
      expect(texteValide).toContain("ROULETTE DE LA MACHINE À SOUVENIRS");
      expect(texteValide).toContain("SALLE · PLANÈTE");
      for (const ligne of texteValide.split("\n")) {
        expect(largeur(ligne)).toBeLessThanOrEqual(COLONNES);
      }
    },
  );
});

describe("service quiz IA statique", () => {
  it("valide sans casse ni accents et gère les réponses vides", async () => {
    const quiz = creerQuizIaStatique(() => 0);
    const espace = museeTerminalService.trouverSalle("espace")!;
    const question = await quiz.genererQuestion(
      espace,
      museeTerminalService.oeuvresDeSalle("espace"),
    );
    expect(question.salleId).toBe("espace");

    expect((await quiz.verifierReponse(espace, question.id, "Le trou noir M87*")).valide).toBe(
      true,
    );
    expect((await quiz.verifierReponse(espace, question.id, "   ")).valide).toBe(false);
    expect((await quiz.verifierReponse(espace, question.id, "apollo")).valide).toBe(false);
  });
});
