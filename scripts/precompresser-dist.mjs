// Pré-compresse le front compilé (apps/web/dist) en .gz, une seule fois au build.
// Le serveur (serveStatic precompressed) sert ensuite ces fichiers aux navigateurs qui
// acceptent gzip : le poids réellement transféré correspond au poids gzip du manifeste
// EROOM, sans recompresser à chaque requête.
import { gzipSync } from "node:zlib";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** Formats textuels ou binaires non compressés (les woff2, images et sons le sont déjà). */
export const EXTENSIONS_COMPRESSIBLES = new Set([
  ".html",
  ".js",
  ".mjs",
  ".css",
  ".json",
  ".svg",
  ".txt",
  ".xml",
  ".glb",
  ".gltf",
  ".ttf",
  ".otf",
  ".wasm",
]);

function* fichiers(dossier) {
  for (const entree of readdirSync(dossier, { withFileTypes: true })) {
    const chemin = resolve(dossier, entree.name);
    if (entree.isDirectory()) yield* fichiers(chemin);
    else if (entree.isFile()) yield chemin;
  }
}

/**
 * Écrit `<fichier>.gz` à côté de chaque fichier compressible, avec le même niveau gzip
 * que scripts/eroom-manifest.mjs. Un .gz qui ne fait pas gagner d'octets n'est pas écrit.
 */
export function precompresserDossier(dossier) {
  let ecrits = 0;
  let avant = 0;
  let apres = 0;
  for (const chemin of fichiers(dossier)) {
    if (!EXTENSIONS_COMPRESSIBLES.has(extname(chemin).toLowerCase())) continue;
    const brut = readFileSync(chemin);
    const compresse = gzipSync(brut);
    if (compresse.byteLength >= brut.byteLength) continue;
    writeFileSync(`${chemin}.gz`, compresse);
    ecrits++;
    avant += brut.byteLength;
    apres += compresse.byteLength;
  }
  return { ecrits, avant, apres };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dist = resolve(fileURLToPath(new URL("../apps/web/dist", import.meta.url)));
  const { ecrits, avant, apres } = precompresserDossier(dist);
  const ko = (octets) => `${Math.round(octets / 1024)} Ko`;
  console.log(`Pré-compression gzip : ${ecrits} fichiers, ${ko(avant)} -> ${ko(apres)}.`);
}
