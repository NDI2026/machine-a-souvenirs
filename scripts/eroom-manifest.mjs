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
const contenuEquipes = JSON.parse(
  readFileSync(resolve(root, "packages/content/data/salle.json"), "utf8"),
);
const carteParDefaut = { rarete: "rare", impact: 5, audace: 5, eco: 5 };
const resumeDe = (description) => {
  const phrase = /^.+?[.!?…](?=\s|$)/.exec(description)?.[0] ?? description;
  if (phrase.length <= 280) return phrase;
  const coupe = phrase.slice(0, 279);
  const espace = coupe.lastIndexOf(" ");
  return `${(espace > 0 ? coupe.slice(0, espace) : coupe).trimEnd()}…`;
};
const oeuvres = Object.fromEntries(
  contenuEquipes.map(({ nom, oeuvres }) => {
    const salle = nom.normalize("NFD").replaceAll(/[̀-ͯ]/g, "").trim().toLowerCase();
    return [
      salle,
      oeuvres.map((oeuvre) => {
        const image = oeuvre["chemin de l'image"];
        return {
          id: image.replace(/\.[a-z]+$/, ""),
          salle,
          annee: oeuvre.annee,
          titre: oeuvre.nom,
          statut: oeuvre.statut,
          auteurs: oeuvre.auteurs ?? "Équipe du musée",
          resume: oeuvre.resume ?? resumeDe(oeuvre.description),
          description: oeuvre.description,
          pourquoi: oeuvre.pourquoi,
          quiz: oeuvre.quiz,
          carte: oeuvre.carte ?? carteParDefaut,
          alt: oeuvre.alt ?? oeuvre.nom,
          aVerifier: oeuvre.aVerifier ?? false,
          image,
          artefact: oeuvre.artefact,
          credit: oeuvre.credit,
        };
      }),
    ];
  }),
);

function fichierGzipOctets(fichier) {
  const chemin = resolve(dist, fichier);
  if (!chemin.startsWith(`${dist}${sep}`)) throw new Error(`Fichier hors dist : ${fichier}`);
  return gzipSync(readFileSync(chemin)).byteLength;
}

// Polices : le navigateur ne télécharge que les variantes utiles (woff2, unicode-range), et sa
// mesure les compte. Le manifeste est le plancher des ressources toujours chargées : y compter
// les 36 fichiers de police (woff et woff2) gonflerait T0 d'environ 330 Ko jamais téléchargés.
const POLICE = /\.(woff2?|ttf|otf|eot)$/i;

function ressourcesEntree(cle, manifeste, rassemble = new Set()) {
  const entree = manifeste[cle];
  if (!entree) throw new Error(`Entrée Vite absente : ${cle}`);
  rassemble.add(entree.file);
  for (const css of entree.css ?? []) rassemble.add(css);
  for (const asset of entree.assets ?? []) if (!POLICE.test(asset)) rassemble.add(asset);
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
