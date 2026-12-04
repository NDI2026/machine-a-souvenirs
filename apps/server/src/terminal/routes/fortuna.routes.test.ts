import { describe, expect, it } from "vitest";
import stringWidth from "string-width";
import { getOeuvre, getOeuvres, getSalles, type Oeuvre } from "@mas/content";
import { ROUE, seqRng, type Rng } from "@mas/core";
import { COLONNES, sansAnsi } from "@mas/core/ascii";
import { creerApp } from "../../app";
import { museeService } from "../../services/musee.service";
import { creerModuleTerminal } from "../index";
import { LIMITES_ROULETTE_PAR_DEFAUT, type OptionsTerminal } from "../models/terminal.model";

const BASE = "https://machine-a-souvenirs.example.org";
const CURL = { "user-agent": "curl/8.5.0", accept: "*/*" };
const ESC = String.fromCodePoint(27);
const SEQUENCES = new RegExp(`${ESC}\\[[0-9;?]*[A-Za-z]`, "g");

/** Un RNG dont le premier tirage donne la case `index`. */
const rngVers = (index: number): Rng => seqRng([index, 500, 250, 1800]);

const appTerminal = (options: OptionsTerminal = {}) => {
  const { routes, introuvable } = creerModuleTerminal(museeService, {
    urlPublique: BASE,
    dormir: async () => {},
    ...options,
  });
  routes.notFound(introuvable);
  return routes;
};

type App = ReturnType<typeof appTerminal>;

const repondre = (app: App, oeuvre: Oeuvre, champs: Record<string, string>, chemin?: string) =>
  app.request(chemin ?? `/salle/${oeuvre.salle}`, {
    method: "POST",
    headers: { ...CURL, "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ oeuvre: oeuvre.id, ...champs }).toString(),
  });

const lettre = (index: number) => "abcd"[index]!;
const bonneReponse = (oeuvre: Oeuvre, numero = 1) => lettre(oeuvre.quiz[numero - 1]!.bonne);
const mauvaiseReponse = (oeuvre: Oeuvre, numero = 1) => {
  const { bonne, choix } = oeuvre.quiz[numero - 1]!;
  return lettre((bonne + 1) % choix.length);
};

const visible = async (res: Response) => sansAnsi((await res.text()).replace(SEQUENCES, ""));

/** Toutes les lignes, couleurs et curseur retirés, en 80 colonnes et sans code de contrôle. */
function verifierLignes(texte: string, ou: string) {
  for (const [n, ligne] of texte.split("\n").entries()) {
    expect(ligne, `${ou} ligne ${n + 1}`).not.toMatch(/\p{Cc}/u);
    expect(stringWidth(ligne), `${ou} ligne ${n + 1} : « ${ligne} »`).toBeLessThanOrEqual(COLONNES);
  }
}

const trouNoir = getOeuvre("trou-noir-2019")!;

describe("la question de Fortuna sur la fiche d'une œuvre", () => {
  const app = creerApp({ urlPublique: BASE });

  it("pose la première question du quiz, ses choix, et la commande pour répondre", async () => {
    const texte = await visible(
      await app.request("/salle/espace?oeuvre=trou-noir-2019", { headers: CURL }),
    );
    expect(texte).toContain("LA QUESTION DE FORTUNA · 1/3");
    expect(texte).toContain(trouNoir.quiz[0]!.q);
    for (const [i, choix] of trouNoir.quiz[0]!.choix.entries()) {
      expect(texte).toContain(`${lettre(i)}) ${choix}`);
    }
    // POST sur l'adresse de la salle : la même que sur le site.
    expect(texte.replace(/\\\n\s*/g, "")).toMatch(
      new RegExp(`curl -sL .*${BASE}/salle/espace.*-d oeuvre=trou-noir-2019.*-d reponse=a`),
    );
  });

  it("montre l'illustration de l'œuvre à côté de sa carte", async () => {
    const texte = await visible(
      await app.request("/salle/espace?oeuvre=trou-noir-2019", { headers: CURL }),
    );
    expect(texte).toMatch(/CARTE · .*M87\* · ANNEAU EHT|M87\* · ANNEAU EHT/s);
    const carte = texte.split("\n").find((l) => l.includes("Impact"))!;
    expect(carte.length).toBeGreaterThan(40); // l'illustration est sur la même ligne
  });
});

describe("POST /salle/<id> : répondre à Fortuna", () => {
  it("bonne réponse : contrôle, verdict, roulette, portail, puis la salle tirée", async () => {
    const app = appTerminal({ rng: rngVers(12) });
    const res = await repondre(app, trouNoir, { reponse: bonneReponse(trouNoir) });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toMatch(/^text\/plain; charset=utf-8/i);
    const brut = await res.text();
    expect(brut.startsWith(`${ESC}[?25l`)).toBe(true);
    expect(brut.endsWith(`${ESC}[?25h`)).toBe(true);
    const texte = sansAnsi(brut.replace(SEQUENCES, ""));
    const ordre = [
      "CONTRÔLE DU SOUVENIR",
      "✓ SOUVENIR CONFIRMÉ",
      "FORTUNA LANCE LA BILLE POUR VOUS",
      "Redirection vers la roulette dans 1",
      "LA ROULETTE DES SOUVENIRS",
      "Case 12 · noire · ● ESPACE",
      "Ouverture du portail vers Espace",
      "LA ROULETTE VOUS CONDUIT DANS LA SALLE ESPACE",
      "SALLE · ESPACE",
    ].map((etape) => texte.indexOf(etape));
    expect(ordre.every((i) => i >= 0)).toBe(true);
    expect([...ordre].sort((a, b) => a - b)).toEqual(ordre);
    expect(ROUE[12]).toBe("espace");
  });

  it("mauvaise réponse : la bonne, ce qu'il fallait retenir, la question suivante, pas de roulette", async () => {
    const app = appTerminal();
    const texte = await visible(
      await repondre(app, trouNoir, { reponse: mauvaiseReponse(trouNoir) }),
    );
    expect(texte).toContain("✗ CE SOUVENIR S'EST BROUILLÉ");
    expect(texte).toContain(
      `${trouNoir.quiz[0]!.choix[trouNoir.quiz[0]!.bonne]!}  ← la bonne réponse`,
    );
    expect(texte).toContain("CE QU'IL FALLAIT RETENIR");
    expect(texte.replace(/\\\n\s*/g, "")).toContain("-d question=2");
    expect(texte).not.toContain("LA ROULETTE DES SOUVENIRS");
  });

  it("répond à la question demandée (question=2), et l'œuvre peut venir de l'URL", async () => {
    const app = appTerminal();
    const juste = await visible(
      await repondre(app, trouNoir, { question: "2", reponse: bonneReponse(trouNoir, 2) }),
    );
    expect(juste).toContain(trouNoir.quiz[1]!.q);
    expect(juste).toContain("✓ SOUVENIR CONFIRMÉ");
    const parUrl = await app.request("/salle/espace?oeuvre=trou-noir-2019", {
      method: "POST",
      headers: { ...CURL, "content-type": "application/x-www-form-urlencoded" },
      body: `reponse=${mauvaiseReponse(trouNoir)}`,
    });
    expect(await visible(parUrl)).toContain("✗ CE SOUVENIR S'EST BROUILLÉ");
  });

  it("formulaire incomplet ou réponse illisible : 400, et comment répondre", async () => {
    const app = appTerminal();
    const cas: Array<[string, Record<string, string>]> = [
      ["/salle/espace", { oeuvre: "inconnue", reponse: "a" }],
      ["/salle/planete", { reponse: "a" }], // l'œuvre n'est pas dans cette salle
      ["/salle/espace", { reponse: "z" }],
      ["/salle/espace", { question: "9", reponse: "a" }],
    ];
    for (const [chemin, champs] of cas) {
      const res = await repondre(app, trouNoir, champs, chemin);
      expect(res.status, JSON.stringify(champs)).toBe(400);
      expect(await visible(res)).toContain("FORTUNA N'A PAS COMPRIS");
    }
    const inconnue = await repondre(app, trouNoir, { reponse: "a" }, "/salle/nulle-part");
    expect(inconnue.status).toBe(404);
  });

  it("trop d'animations en cours : le verdict et le tirage, sans animation", async () => {
    const app = appTerminal({
      rng: rngVers(3),
      limitesRoulette: { ...LIMITES_ROULETTE_PAR_DEFAUT, animationsSimultanees: 0 },
    });
    const brut = await (await repondre(app, trouNoir, { reponse: bonneReponse(trouNoir) })).text();
    expect(brut).not.toMatch(new RegExp(`${ESC}\\[\\d+A`));
    expect(sansAnsi(brut)).toContain("✓ SOUVENIR CONFIRMÉ");
    expect(sansAnsi(brut)).toContain("Case 3 ·");
  });

  it("partage la limite des lancers avec la roulette", async () => {
    const app = appTerminal({
      limitesRoulette: { ...LIMITES_ROULETTE_PAR_DEFAUT, debit: { max: 1, fenetreMs: 60_000 } },
    });
    expect((await app.request("/?roulette", { headers: CURL })).status).toBe(200);
    const refus = await repondre(app, trouNoir, { reponse: "a" });
    expect(refus.status).toBe(429);
  });

  it("un navigateur qui poste sur /salle/<id> passe son chemin", async () => {
    const app = creerApp({ urlPublique: BASE });
    app.post("/salle/:id", (c) => c.html("<html>3D</html>"));
    const res = await app.request("/salle/espace", {
      method: "POST",
      headers: { "user-agent": "Mozilla/5.0", "content-type": "application/x-www-form-urlencoded" },
      body: "oeuvre=trou-noir-2019&reponse=a",
    });
    expect(await res.text()).toBe("<html>3D</html>");
  });

  it("tout tient en 80 colonnes : chaque question de chaque œuvre, juste ou fausse", async () => {
    const app = appTerminal({ rng: rngVers(0) });
    for (const salle of getSalles()) {
      for (const oeuvre of getOeuvres(salle.id)) {
        for (const numero of oeuvre.quiz.keys()) {
          const fausse = await repondre(app, oeuvre, {
            question: String(numero + 1),
            reponse: mauvaiseReponse(oeuvre, numero + 1),
          });
          verifierLignes(await visible(fausse), `${oeuvre.id} q${numero + 1} fausse`);
        }
      }
      // Une bonne réponse par salle : la roulette, le portail et la page de la salle (zéro).
      const [premiere] = getOeuvres(salle.id);
      const juste = await repondre(app, premiere!, { reponse: bonneReponse(premiere!) });
      verifierLignes(await visible(juste), `${premiere!.id} juste`);
    }
  }, 30_000);
});
