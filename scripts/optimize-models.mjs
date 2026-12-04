// Optimise les modèles Blender : assets-src/models/*.glb -> apps/web/public/models/*.glb
// Compression meshopt (décodeur intégré à three : aucun fichier externe à charger) + textures webp.
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { gltfTransform } from "./gltf-transform.mjs";

const SOURCE = "assets-src/models";
const CIBLE = "apps/web/public/models";
const fichiers = readdirSync(SOURCE).filter((f) => f.endsWith(".glb"));

if (fichiers.length === 0) {
  console.log(`Aucun .glb dans ${SOURCE}/ — exportez vos modèles Blender ici (voir README).`);
  process.exit(0);
}

for (const fichier of fichiers) {
  const entree = join(SOURCE, fichier);
  const sortie = join(CIBLE, fichier);
  gltfTransform([
    "optimize",
    entree,
    sortie,
    "--compress",
    "meshopt",
    "--texture-compress",
    "webp",
    "--texture-size",
    "1024",
  ]);
  const ko = (f) => Math.round(statSync(f).size / 1024);
  console.log(`✔ ${fichier} : ${ko(entree)} Ko -> ${ko(sortie)} Ko`);
}
