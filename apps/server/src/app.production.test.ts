import { afterEach, describe, expect, it, vi } from "vitest";

const fichiers = vi.hoisted(() => ({ lus: [] as string[] }));
vi.mock("node:fs", async (original) => {
  const fs = await original<typeof import("node:fs")>();
  return {
    ...fs,
    readFileSync: ((chemin: Parameters<typeof fs.readFileSync>[0], ...reste: unknown[]) => {
      if (String(chemin).endsWith("salle.html")) {
        fichiers.lus.push(String(chemin));
        return "<!doctype html><title>salle</title>";
      }
      return (fs.readFileSync as (...a: unknown[]) => unknown)(chemin, ...reste);
    }) as typeof fs.readFileSync,
  };
});

afterEach(() => {
  vi.unstubAllEnvs();
  fichiers.lus = [];
});

describe("creerApp en production", () => {
  it("sert la page du build pour chaque salle", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.resetModules();
    const { creerApp } = await import("./app");

    const res = await creerApp().request("/salle/espace", {
      headers: { accept: "text/html", "user-agent": "Mozilla/5.0" },
    });

    expect(res.status).toBe(200);
    expect(await res.text()).toBe("<!doctype html><title>salle</title>");
    expect(fichiers.lus).toHaveLength(1);
    expect(fichiers.lus[0]).toMatch(/apps[/\\]web[/\\]dist[/\\]salle\.html$/);
  });

  it("hors production, ne lit pas le build", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.resetModules();
    const { creerApp } = await import("./app");

    creerApp();

    expect(fichiers.lus).toHaveLength(0);
  });
});
