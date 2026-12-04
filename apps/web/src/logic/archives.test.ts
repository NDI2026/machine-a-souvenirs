import { describe, expect, it } from "vitest";
import type { Oeuvre } from "@mas/content";
import { largeur } from "@mas/core/ascii";
import {
  archivesZero,
  authenticite,
  corrompre,
  ecranArchive,
  estManquante,
  hacher,
} from "./archives";

const bug: Oeuvre = {
  id: "bug-2038",
  salle: "zero",
  annee: 2038,
  titre: "Le Bug",
  statut: "corrompu",
  auteurs: "L'horloge",
  resume: "Le 19 janvier 2038, toutes les horloges du monde sont revenues en 1901.",
  description: "ARCHIVE CORROMPUE · FICTION. Authenticité : 41 %.",
  pourquoi: "Pour se souvenir que le temps, lui aussi, peut planter.",
  quiz: [],
  carte: { rarete: "legendaire", impact: 10, audace: 10, eco: 0 },
  alt: "Une horloge",
  aVerifier: false,
};

describe("archives de la salle zéro", () => {
  it("remplit toujours les 6 emplacements, les vraies archives d'abord", () => {
    const a = archivesZero([bug]);
    expect(a).toHaveLength(6);
    expect(a[0]).toBe(bug);
    expect(a.slice(1).every(estManquante)).toBe(true);
    expect(new Set(a.map((o) => o.id)).size).toBe(6);
    expect(
      archivesZero(Array.from({ length: 9 }, (_, i) => ({ ...bug, id: `b${i}` }))),
    ).toHaveLength(6);
  });

  it("lit l'authenticité annoncée, sinon en tire une stable", () => {
    expect(authenticite(bug)).toBe(41);
    const autre = { id: "autre", description: "sans pourcentage" };
    expect(authenticite(autre)).toBe(authenticite(autre));
    expect(authenticite(autre)).toBeGreaterThanOrEqual(7);
    expect(authenticite(archivesZero([])[0]!)).toBe(0);
  });

  it("partage des archives manquantes non modifiables", () => {
    expect(Object.isFrozen(archivesZero([])[0]!)).toBe(true);
  });

  it("met l'archive en page dans un cadre de largeur fixe", () => {
    const ecran = ecranArchive(bug, 1, 40);
    expect(ecran[0]).toMatch(/^╔═+╗$/);
    expect(ecran.at(-1)).toMatch(/^╚═+╝$/);
    expect(ecran.every((l) => largeur(l) === 40)).toBe(true);
    expect(ecran.join("\n")).toContain("ARCHIVE CORROMPUE · #01");
    expect(ecran.join("\n")).toContain("2038");
    expect(ecranArchive(archivesZero([])[0]!, 2).join("\n")).toContain("????");
  });

  it("corrompt une ligne de façon reproductible, sans toucher au cadre", () => {
    const l = "║ BONJOUR LE MONDE ║";
    expect(corrompre(l, 0, 1)).toBe(l);
    expect(corrompre(l, 0.5, 7)).toBe(corrompre(l, 0.5, 7));
    expect(corrompre(l, 1, 3).startsWith("║")).toBe(true);
    expect(corrompre(l, 1, 3)).not.toContain("B");
    expect(Array.from(corrompre(l, 0.3, 2))).toHaveLength(Array.from(l).length);
    expect(hacher("a")).not.toBe(hacher("b"));
  });
});
