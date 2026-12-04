import { gzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const DIST = resolve(fileURLToPath(new URL("../apps/web/dist", import.meta.url)));

// apps/web/dist simulé en mémoire ; les vraies données des salles sont lues sur le disque
const build = vi.hoisted(() => ({ fichiers: {}, ecrit: {} }));
vi.mock("node:fs", async (importOriginal) => {
  const fs = await importOriginal();
  const dansDist = (f) => f.includes(`${"apps/web/dist"}`);
  return {
    ...fs,
    readFileSync: (f, enc) => {
      if (f in build.fichiers) return enc ? build.fichiers[f] : Buffer.from(build.fichiers[f]);
      if (dansDist(f)) throw new Error(`ENOENT ${f}`);
      return fs.readFileSync(f, enc);
    },
    existsSync: (f) => (dansDist(f) ? f in build.fichiers : fs.existsSync(f)),
    writeFileSync: (f, contenu) => {
      build.ecrit[f] = contenu;
    },
  };
});

const fichier = (chemin, contenu) => (build.fichiers[resolve(DIST, chemin)] = contenu);
const DONNEES = fileURLToPath(new URL("../packages/content/data/", import.meta.url));
const gz = (texte) => gzipSync(Buffer.from(texte)).byteLength;

function buildComplet() {
  fichier(
    ".vite/manifest.json",
    JSON.stringify({
      "index.html": { file: "assets/hub.js", css: ["assets/site.css"], imports: ["_three.js"] },
      "salle.html": { file: "assets/salle.js", imports: ["_three.js"] },
      "_three.js": { file: "assets/three.js", assets: ["assets/police.woff2"] },
    }),
  );
  fichier(
    ".vite/manifest-lite.json",
    JSON.stringify({ "src/eroom/lite.ts": { name: "lite", file: "assets-lite/lite.js" } }),
  );
  for (const [chemin, contenu] of Object.entries({
    "index.html": "<html>hub</html>",
    "salle.html": "<html>salle</html>",
    "hub-lite.html": "<html>lite</html>",
    "salle-lite.html": "<html>salle lite</html>",
    "assets/hub.js": "hub();".repeat(50),
    "assets/salle.js": "salle();".repeat(50),
    "assets/site.css": "body{}".repeat(20),
    "assets/three.js": "three();".repeat(400),
    "assets/police.woff2": "police",
    "assets-lite/lite.js": "lite();".repeat(80),
    "favicon.svg": "<svg/>",
    "scenes/hub.glb": "glb-hub".repeat(300),
    "scenes/salle.glb": "glb-salle".repeat(300),
  })) {
    fichier(chemin, contenu);
  }
}

/** Lance le script comme au build ; renvoie le manifeste écrit (ou l'erreur levée). */
async function generer() {
  vi.resetModules();
  await import("./eroom-manifest.mjs");
  return JSON.parse(build.ecrit[resolve(DIST, "eroom-manifest.json")]);
}

beforeEach(() => {
  build.fichiers = {};
  build.ecrit = {};
  vi.spyOn(console, "log").mockImplementation(() => undefined);
});

afterEach(() => vi.restoreAllMocks());

describe("eroom-manifest", () => {
  // Les polices ne sont pas dans ce plancher : le navigateur ne charge que les variantes
  // utiles (woff2, unicode-range), et sa mesure les compte. Les compter toutes gonflerait T0.
  it("pèse la rotonde : HTML, JS, CSS, modèle 3D et données de l'API, compressés, sans les polices", async () => {
    buildComplet();

    const manifeste = await generer();

    const salles = JSON.parse(
      (await vi.importActual("node:fs")).readFileSync(
        fileURLToPath(new URL("../packages/content/data/salles.json", import.meta.url)),
        "utf8",
      ),
    );
    const attendu = [
      "assets/hub.js",
      "assets/site.css",
      "assets/three.js",
      "index.html",
      "favicon.svg",
      "scenes/hub.glb",
    ].reduce(
      (total, f) => total + gz(build.fichiers[resolve(DIST, f)]),
      gz(JSON.stringify(salles)),
    );
    expect(manifeste.hub.T0).toBe(attendu);
    expect(manifeste.hub.T1).toBeLessThan(manifeste.hub.T0);
  });

  it("pèse chaque salle en version 3D et en version légère, avec ses fiches", async () => {
    buildComplet();

    const manifeste = await generer();

    expect(Object.keys(manifeste.salle)).toEqual(
      expect.arrayContaining(["espace", "planete", "zero"]),
    );
    for (const { T0, T1 } of Object.values(manifeste.salle)) {
      expect(T1).toBeGreaterThan(0);
      expect(T1).toBeLessThan(T0);
    }
    // la salle la plus fournie pèse plus que la plus courte : les fiches sont bien comptées
    const poids = Object.values(manifeste.salle).map((p) => p.T1);
    expect(Math.max(...poids)).toBeGreaterThan(Math.min(...poids));
    expect(console.log).toHaveBeenCalledWith(
      "Manifeste EROOM généré :",
      resolve(DIST, "eroom-manifest.json"),
    );
  });

  it("complète les fiches comme l'API avant de les peser (résumé, auteurs, carte…)", async () => {
    buildComplet();
    const salle = { id: "espace", nom: "Espace", couleur: "#000", intro: "Le ciel." };
    const minimale = (nom, description) => ({
      nom,
      "chemin de l'image": `${nom}-2020.webp`,
      annee: 2020,
      statut: "reel",
      description,
      pourquoi: "Parce que.",
      quiz: [],
    });
    const descriptions = ["Courte. Suite.", `${"mot ".repeat(80)}fin`, "a".repeat(300)];
    build.fichiers[resolve(DONNEES, "salles.json")] = JSON.stringify([salle]);
    build.fichiers[resolve(DONNEES, "salle.json")] = JSON.stringify([
      { nom: "Espace", oeuvres: descriptions.map((d, i) => minimale(`o${i}`, d)) },
    ]);

    const manifeste = await generer();

    const resumes = ["Courte.", `${"mot ".repeat(69).trimEnd()}…`, `${"a".repeat(279)}…`];
    const detail = {
      ...salle,
      oeuvres: descriptions.map((description, i) => ({
        id: `o${i}-2020`,
        salle: "espace",
        annee: 2020,
        titre: `o${i}`,
        statut: "reel",
        auteurs: "Équipe du musée",
        resume: resumes[i],
        description,
        pourquoi: "Parce que.",
        quiz: [],
        carte: { rarete: "rare", impact: 5, audace: 5, eco: 5 },
        alt: `o${i}`,
        aVerifier: false,
        image: `o${i}-2020.webp`,
      })),
    };
    const lite = ["salle-lite.html", "assets-lite/lite.js"].map(
      (f) => build.fichiers[resolve(DIST, f)],
    );
    expect(manifeste.salle.espace.T1).toBe(
      lite.reduce((total, f) => total + gz(f), gz(JSON.stringify(detail))),
    );
  });

  it.each([
    [
      "l'entrée légère est absente",
      () => fichier(".vite/manifest-lite.json", "{}"),
      "Entrée de bundle Three.js absente du manifeste lite.",
    ],
    [
      "une dépendance de bundle manque",
      () =>
        fichier(
          ".vite/manifest.json",
          JSON.stringify({ "index.html": { file: "assets/hub.js", imports: ["_perdu.js"] } }),
        ),
      "Entrée Vite absente : _perdu.js",
    ],
    [
      "un fichier sort du dossier de build",
      () =>
        fichier(
          ".vite/manifest.json",
          JSON.stringify({ "index.html": { file: "../../secret.txt" } }),
        ),
      "Fichier hors dist : ../../secret.txt",
    ],
    [
      "le modèle 3D n'a pas été exporté",
      () => delete build.fichiers[resolve(DIST, "scenes/hub.glb")],
      "Média EROOM absent : scenes/hub.glb",
    ],
  ])("refuse de mentir sur le poids si %s", async (_cas, casser, message) => {
    buildComplet();
    casser();

    await expect(generer()).rejects.toThrow(message);
  });
});
