import { describe, expect, it, vi } from "vitest";
import { CLI, gltfTransform } from "./gltf-transform.mjs";

describe("gltfTransform", () => {
  it("lance la CLI du dépôt avec le node courant, sans passer par le PATH", () => {
    const executer = vi.fn();

    gltfTransform(["optimize", "a.glb", "b.glb"], { executer });

    expect(executer).toHaveBeenCalledWith(process.execPath, [CLI, "optimize", "a.glb", "b.glb"], {
      stdio: "inherit",
    });
    expect(CLI).toMatch(/node_modules[/\\]@gltf-transform[/\\]cli[/\\]bin[/\\]cli\.js$/);
  });

  it("demande npm install si la CLI n'est pas installée", () => {
    const executer = vi.fn();

    expect(() => gltfTransform(["--version"], { executer, cli: "/nulle/part/cli.js" })).toThrow(
      "lancez « npm install »",
    );
    expect(executer).not.toHaveBeenCalled();
  });
});
