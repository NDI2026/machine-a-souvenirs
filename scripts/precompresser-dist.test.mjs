import { gunzipSync, gzipSync } from "node:zlib";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { precompresserDossier } from "./precompresser-dist.mjs";

describe("precompresserDossier", () => {
  let dossier;
  beforeEach(() => {
    dossier = mkdtempSync(join(tmpdir(), "precompresser-"));
  });
  afterEach(() => rmSync(dossier, { recursive: true, force: true }));

  it("écrit un .gz identique au poids gzip compté par le manifeste EROOM", () => {
    const js = "const musee = 'souvenir';\n".repeat(200);
    mkdirSync(join(dossier, "assets"));
    writeFileSync(join(dossier, "assets", "hub.js"), js);

    const bilan = precompresserDossier(dossier);

    const gz = readFileSync(join(dossier, "assets", "hub.js.gz"));
    expect(gunzipSync(gz).toString()).toBe(js);
    expect(gz.byteLength).toBe(gzipSync(Buffer.from(js)).byteLength);
    expect(bilan).toEqual({ ecrits: 1, avant: js.length, apres: gz.byteLength });
  });

  it("ignore les formats déjà compressés et les fichiers qui ne gagnent rien", () => {
    writeFileSync(join(dossier, "police.woff2"), "x".repeat(4096));
    writeFileSync(join(dossier, "court.css"), "a{}");

    expect(precompresserDossier(dossier).ecrits).toBe(0);
    expect(existsSync(join(dossier, "police.woff2.gz"))).toBe(false);
    expect(existsSync(join(dossier, "court.css.gz"))).toBe(false);
  });

  it("compresse aussi les scènes 3D .glb", () => {
    writeFileSync(join(dossier, "hub.glb"), Buffer.alloc(8192, 7));
    expect(precompresserDossier(dossier).ecrits).toBe(1);
    expect(existsSync(join(dossier, "hub.glb.gz"))).toBe(true);
  });
});
