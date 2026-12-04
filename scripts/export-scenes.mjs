// Exporte les maquettes Blender (rotonde + gabarit de salle) pour le site :
//   assets-src/blender/Musée3D_v2.blend  →  apps/web/public/scenes/{hub,salle}.glb
// Blender doit être installé (sinon : BLENDER=/chemin/vers/blender npm run scenes:export).
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

// npx installé à côté du node qui exécute ce script : chemin absolu, pas de recherche dans le PATH.
const NPX = join(dirname(process.execPath), "npx");

const BLENDER =
  process.env.BLENDER ??
  ["/Applications/Blender.app/Contents/MacOS/Blender", "blender"].find(
    (b) => b === "blender" || existsSync(b),
  );
const FICHIER = "assets-src/blender/Musée3D_v2.blend";
const SCRIPT = "assets-src/blender/scripts/export_web.py";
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
  execFileSync(
    NPX,
    [
      "--yes",
      "@gltf-transform/cli",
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
    ],
    { stdio: "inherit" },
  );
}
console.log("✓ Scènes exportées dans apps/web/public/scenes/");
