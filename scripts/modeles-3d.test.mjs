import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// disque, Blender et CLI simulés : ces scripts s'exécutent dès qu'on les importe
const disque = vi.hoisted(() => ({ glb: [], existe: new Set(), tailles: {} }));
vi.mock("node:fs", () => ({
  readdirSync: () => disque.glb,
  statSync: (f) => ({ size: disque.tailles[f] ?? 0 }),
  existsSync: (f) => disque.existe.has(f),
  mkdtempSync: (prefixe) => `${prefixe}XYZ`,
}));
const blender = vi.hoisted(() => ({ appels: [] }));
vi.mock("node:child_process", () => ({
  execFileSync: (...args) => blender.appels.push(args),
}));
const gltf = vi.hoisted(() => ({ appels: [] }));
vi.mock("./gltf-transform.mjs", () => ({ gltfTransform: (args) => gltf.appels.push(args) }));

class Sortie extends Error {}

/** Exécute le script, comme `node scripts/<nom>`. */
async function lancer(nom) {
  vi.resetModules();
  await import(`./${nom}`).catch((e) => {
    if (!(e instanceof Sortie)) throw e;
  });
}

beforeEach(() => {
  disque.glb = [];
  disque.existe = new Set();
  disque.tailles = {};
  blender.appels = [];
  gltf.appels = [];
  vi.spyOn(console, "log").mockImplementation(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(process, "exit").mockImplementation((code) => {
    throw new Sortie(String(code));
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("optimize-models", () => {
  it("explique où exporter quand il n'y a aucun modèle", async () => {
    disque.glb = ["notes.txt"];

    await lancer("optimize-models.mjs");

    expect(process.exit).toHaveBeenCalledWith(0);
    expect(console.log).toHaveBeenCalledWith(expect.stringContaining("Aucun .glb"));
    expect(gltf.appels).toHaveLength(0);
  });

  it("optimise chaque .glb vers public/models et annonce le gain", async () => {
    disque.glb = ["trou-noir-2019.glb", "lisez-moi.md"];
    disque.tailles = {
      "assets-src/models/trou-noir-2019.glb": 4096 * 1024,
      "apps/web/public/models/trou-noir-2019.glb": 512 * 1024,
    };

    await lancer("optimize-models.mjs");

    expect(gltf.appels).toEqual([
      [
        "optimize",
        "assets-src/models/trou-noir-2019.glb",
        "apps/web/public/models/trou-noir-2019.glb",
        "--compress",
        "meshopt",
        "--texture-compress",
        "webp",
        "--texture-size",
        "1024",
      ],
    ]);
    expect(console.log).toHaveBeenCalledWith("✔ trou-noir-2019.glb : 4096 Ko -> 512 Ko");
  });
});

describe("export-scenes", () => {
  const DEPOT = "/depots/blender";
  const maquettes = () => {
    vi.stubEnv("BLENDER_DEPOT", DEPOT);
    disque.existe.add(`${DEPOT}/Musée3D_v2.blend`).add(`${DEPOT}/scripts/export_web.py`);
  };

  it("cherche les maquettes dans le dépôt Blender cloné à côté de celui-ci", async () => {
    vi.stubEnv("BLENDER_DEPOT", undefined);

    await lancer("export-scenes.mjs");

    expect(console.error).toHaveBeenCalledWith(
      expect.stringMatching(/machine-a-souvenirs-blender\.\n/),
    );
  });

  it("explique comment cloner le dépôt Blender s'il manque", async () => {
    vi.stubEnv("BLENDER_DEPOT", "/nulle/part");

    await lancer("export-scenes.mjs");

    expect(process.exit).toHaveBeenCalledWith(1);
    expect(console.error).toHaveBeenCalledWith(
      expect.stringContaining("machine-a-souvenirs-blender.git"),
    );
    expect(blender.appels).toHaveLength(0);
  });

  it("exporte la rotonde et la salle, puis les optimise sans fusionner les objets", async () => {
    maquettes();
    vi.stubEnv("BLENDER", "/opt/blender");

    await lancer("export-scenes.mjs");

    expect(blender.appels.map(([exe, args]) => [exe, args[3]])).toEqual([
      ["/opt/blender", "Hub"],
      ["/opt/blender", "Salle"],
    ]);
    expect(gltf.appels.map((a) => a[2])).toEqual([
      "apps/web/public/scenes/hub.glb",
      "apps/web/public/scenes/salle.glb",
    ]);
    expect(gltf.appels[0]).toEqual(expect.arrayContaining(["--join", "false", "--prune", "false"]));
    expect(console.log).toHaveBeenCalledWith("✓ Scènes exportées dans apps/web/public/scenes/");
  });

  it.each([
    [
      "l'application macOS si elle est installée",
      true,
      "/Applications/Blender.app/Contents/MacOS/Blender",
    ],
    ["« blender » du PATH sinon", false, "blender"],
  ])("trouve Blender : %s", async (_cas, mac, attendu) => {
    maquettes();
    vi.stubEnv("BLENDER", undefined);
    if (mac) disque.existe.add("/Applications/Blender.app/Contents/MacOS/Blender");

    await lancer("export-scenes.mjs");

    expect(blender.appels[0][0]).toBe(attendu);
  });
});
