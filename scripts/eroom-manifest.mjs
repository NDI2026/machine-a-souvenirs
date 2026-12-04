import { gzipSync } from "node:zlib";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve, sep } from "node:path";

const root = resolve(fileURLToPath(new URL("../", import.meta.url)));
const dist = resolve(root, "apps/web/dist");
const manifestePrincipal = JSON.parse(readFileSync(resolve(dist, ".vite/manifest.json"), "utf8"));
const manifesteLite = JSON.parse(readFileSync(resolve(dist, ".vite/manifest-lite.json"), "utf8"));
const entreeLite = Object.keys(manifesteLite).find((cle) => manifesteLite[cle].name === "lite");
if (!entreeLite) throw new Error("Entrée de bundle Three.js absente du manifeste lite.");
const salles = JSON.parse(
  readFileSync(resolve(root, "packages/content/data/salles.json"), "utf8"),
);
const fichiersOeuvres = ["zero", "planete", "espace", "mobilite", "numerique", "societe", "loisirs"];
const oeuvres = Object.fromEntries(
  fichiersOeuvres.map((id) => [
    id,
    JSON.parse(readFileSync(resolve(root, `packages/content/data/oeuvres/${id}.json`), "utf8")),
  ]),
);

function fichierGzipOctets(fichier) {
  const chemin = resolve(dist, fichier);
  if (!chemin.startsWith(`${dist}${sep}`)) throw new Error(`Fichier hors dist : ${fichier}`);
  return gzipSync(readFileSync(chemin)).byteLength;
}

function ressourcesEntree(cle, manifeste, rassemble = new Set()) {
  const entree = manifeste[cle];
  if (!entree) throw new Error(`Entrée Vite absente : ${cle}`);
  rassemble.add(entree.file);
  for (const css of entree.css ?? []) rassemble.add(css);
  for (const asset of entree.assets ?? []) rassemble.add(asset);
  for (const dependance of entree.imports ?? []) ressourcesEntree(dependance, manifeste, rassemble);
  return rassemble;
}

function ajouterMedias(ressources, medias) {
  for (const media of medias) {
    const chemin = resolve(dist, media);
    if (!chemin.startsWith(`${dist}${sep}`)) throw new Error(`Fichier hors dist : ${media}`);
    if (!existsSync(chemin)) throw new Error(`Média EROOM absent : ${media}`);
    ressources.add(media);
  }
}

function poidsEntree(html, cle, manifeste, apiData, medias) {
  const ressources = ressourcesEntree(cle, manifeste);
  ressources.add(html);
  ajouterMedias(ressources, medias);
  const tailleAssets = [...ressources].reduce((total, fichier) => total + fichierGzipOctets(fichier), 0);
  return tailleAssets + gzipSync(Buffer.from(JSON.stringify(apiData))).byteLength;
}

const hubMedia = ["favicon.svg", "scenes/hub.glb"];
const salleMedia = ["favicon.svg", "scenes/salle.glb"];
const resultats = {
  hub: {
    T0: poidsEntree("index.html", "index.html", manifestePrincipal, salles, hubMedia),
    T1: poidsEntree(
      "hub-lite.html",
      entreeLite,
      manifesteLite,
      salles,
      [],
    ),
  },
  salle: {},
};

for (const salle of salles) {
  const detail = { ...salle, oeuvres: oeuvres[salle.id] };
  resultats.salle[salle.id] = {
    T0: poidsEntree(
      "salle.html",
      "salle.html",
      manifestePrincipal,
      detail,
      salleMedia,
    ),
    T1: poidsEntree(
      "salle-lite.html",
      entreeLite,
      manifesteLite,
      detail,
      [],
    ),
  };
}

writeFileSync(resolve(dist, "eroom-manifest.json"), `${JSON.stringify(resultats, null, 2)}\n`);
console.log("Manifeste EROOM généré :", resolve(dist, "eroom-manifest.json"));
