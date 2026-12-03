import { describe, expect, it } from "vitest";
import { creerCryptoRng, seqRng } from "./rng";
import {
  CASES,
  NB_CASES,
  PAS,
  angleBilleCible,
  easeOutCubic,
  indexDeCase,
  interpolerRotation,
  normaliser,
  rotationPlateauCible,
  tirer,
} from "./roulette";

const EPS = 1e-9;
const proche0 = (angle: number) => {
  const n = normaliser(angle);
  return Math.min(n, Math.PI * 2 - n) < 1e-6;
};

describe("rng", () => {
  it("seqRng rejoue la séquence modulo la borne", () => {
    const rng = seqRng([1, 9, -1]);
    expect([rng(7), rng(7), rng(7), rng(7)]).toEqual([1, 2, 6, 1]);
  });

  it("seqRng refuse une séquence vide", () => {
    expect(() => seqRng([])).toThrow(RangeError);
  });

  it("refuse une borne invalide", () => {
    expect(() => seqRng([1])(0)).toThrow(RangeError);
    expect(() => seqRng([1])(2.5)).toThrow(RangeError);
  });

  it("creerCryptoRng délègue à randomInt", () => {
    const appels: number[] = [];
    const rng = creerCryptoRng((max) => {
      appels.push(max);
      return max - 1;
    });
    expect(rng(7)).toBe(6);
    expect(appels).toEqual([7]);
    expect(() => rng(-1)).toThrow(RangeError);
  });
});

describe("roulette", () => {
  it("a 7 cases, la 0 est la salle secrète", () => {
    expect(NB_CASES).toBe(7);
    expect(CASES[0]).toBe("zero");
  });

  it("tire la case donnée par le rng", () => {
    expect(tirer(seqRng([2]))).toEqual({ index: 2, salle: "espace" });
    expect(tirer(seqRng([0]))).toEqual({ index: 0, salle: "zero" });
  });

  it("retrouve l'index d'une case", () => {
    expect(indexDeCase("loisirs")).toBe(6);
    expect(indexDeCase("inconnue")).toBe(-1);
  });

  it("normalise les angles dans [0, 2π[", () => {
    expect(normaliser(-PAS)).toBeCloseTo(Math.PI * 2 - PAS, 9);
    expect(normaliser(Math.PI * 4 + 1)).toBeCloseTo(1, 9);
  });

  it.each([0, 1, 2, 3, 4, 5, 6])("place la case %i sous le repère", (index) => {
    for (const depart of [0, 1.3, -7.2, 42]) {
      const cible = rotationPlateauCible(depart, index);
      expect(proche0(index * PAS + cible)).toBe(true);
      expect(cible).toBeGreaterThan(depart + 2 * Math.PI * 2 - EPS);
    }
  });

  it("refuse un index de case invalide", () => {
    expect(() => rotationPlateauCible(0, 7)).toThrow(RangeError);
    expect(() => rotationPlateauCible(0, -1)).toThrow(RangeError);
  });

  it("arrête la bille sur le repère en tournant en sens inverse", () => {
    for (const depart of [0, 2.5, -3, 100]) {
      const cible = angleBilleCible(depart);
      expect(proche0(cible)).toBe(true);
      expect(cible).toBeLessThan(depart - 3 * Math.PI * 2);
    }
  });

  it("easeOutCubic est borné et croissant", () => {
    expect(easeOutCubic(-1)).toBe(0);
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(1)).toBe(1);
    expect(easeOutCubic(2)).toBe(1);
    expect(easeOutCubic(0.5)).toBeGreaterThan(0.5);
  });

  it("interpole entre deux rotations", () => {
    expect(interpolerRotation(0, 10, 0)).toBe(0);
    expect(interpolerRotation(0, 10, 1)).toBe(10);
  });
});
