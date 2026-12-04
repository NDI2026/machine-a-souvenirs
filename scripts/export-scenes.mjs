// Exporte les maquettes Blender (rotonde + gabarit de salle) pour le site :
//   ../machine-a-souvenirs-blender/Musée3D_v2.blend  →  apps/web/public/scenes/{hub,salle}.glb
// Les maquettes vivent dans leur propre dépôt (NDI2026/machine-a-souvenirs-blender), cloné à côté
// de celui-ci ; sinon : BLENDER_DEPOT=/chemin/vers/le/depot npm run scenes:export.
// Blender doit être installé (sinon : BLENDER=/chemin/vers/blender npm run scenes:export).
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { gltfTransform } from "./gltf-transform.mjs";

const DEPOT = resolve(process.env.BLENDER_DEPOT ?? "../machine-a-souvenirs-blender");
const FICHIER = join(DEPOT, "Musée3D_v2.blend");
const SCRIPT = join(DEPOT, "scripts", "export_web.py");

if (!existsSync(FICHIER) || !existsSync(SCRIPT)) {
  console.error(
    `Maquettes introuvables dans ${DEPOT}.\n` +
      "Clonez git@github.com:NDI2026/machine-a-souvenirs-blender.git à côté de ce dépôt,\n" +
      "ou indiquez son emplacement : BLENDER_DEPOT=/chemin/vers/le/depot npm run scenes:export",
  );
  process.exit(1);
}

const BLENDER =
  process.env.BLENDER ??
  ["/Applications/Blender.app/Contents/MacOS/Blender", "blender"].find(
    (b) => b === "blender" || existsSync(b),
  );
const temp = mkdtempSync(join(tmpdir(), "mas-scenes-"));

for (const [scene, nom] of [
  ["Hub", "hub"],
  ["Salle", "salle"],
]) {
  const brut = join(temp, `${nom}.glb`);
  execFileSync(BLENDER, ["-b", FICHIER, "-S", scene, "--python", SCRIPT, "--", brut], {
    stdio: ["ignore", "ignore", "inherit"],
  });
  // Les noms des objets sont utilisés par le site : on ne fusionne ni n'aplatit rien.
  gltfTransform([
    "optimize",
    brut,
    `apps/web/public/scenes/${nom}.glb`,
    "--compress",
    "meshopt",
    "--texture-compress",
    "webp",
    "--texture-size",
    "2048",
    ...["--join", "--flatten", "--instance", "--palette", "--simplify", "--prune"].flatMap(
      (option) => [option, "false"],
    ),
  ]);
}
console.log("✓ Scènes exportées dans apps/web/public/scenes/");
