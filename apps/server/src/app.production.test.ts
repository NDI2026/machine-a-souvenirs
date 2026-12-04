import { afterEach, describe, expect, it, vi } from "vitest";

const eroom = vi.hoisted(() => ({ dossier: "" }));
vi.mock("./eroom/pages", () => ({
  ajouterPagesEroom: (_app: unknown, _sessions: unknown, _musee: unknown, dossier: string) => {
    eroom.dossier = dossier;
  },
}));

afterEach(() => vi.unstubAllEnvs());

describe("creerApp en production", () => {
  it("monte les pages EROOM sur le build du site", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const { creerApp } = await import("./app");

    creerApp();

    expect(eroom.dossier).toMatch(/apps[/\\]web[/\\]dist[/\\]$/);
  });
});
