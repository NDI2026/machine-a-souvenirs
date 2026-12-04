// Lance la CLI @gltf-transform/cli installée par npm install (dépendance de dev du dépôt),
// avec le node qui exécute ce script : ni npx, ni recherche dans le PATH.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const CLI = fileURLToPath(
  new URL("../node_modules/@gltf-transform/cli/bin/cli.js", import.meta.url),
);

/** gltf-transform <arguments…>, sortie affichée dans le terminal. */
export function gltfTransform(args, { executer = execFileSync, cli = CLI } = {}) {
  if (!existsSync(cli)) {
    throw new Error(`CLI gltf-transform introuvable (${cli}) : lancez « npm install ».`);
  }
  executer(process.execPath, [cli, ...args], { stdio: "inherit" });
}
