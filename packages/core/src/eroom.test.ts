import { describe, expect, it } from "vitest";
import {
  SEUIL_EROOM_OCTETS,
  budgetEroom,
  choisirPalierEroom,
  poidsConformeEroom,
  type PoidsParPalier,
} from "./eroom";

const poids: PoidsParPalier = {
  T0: 900_000,
  T1: 600_000,
  T2: 400_000,
  T3: 260_000,
  T4: 170_000,
  T5: 110_000,
  T6: 70_000,
  T7: 40_000,
  T8: 18_000,
};

describe("règle EROOM", () => {
  it("autorise le palier complet comme première page", () => {
    expect(budgetEroom(null)).toBe(Number.POSITIVE_INFINITY);
    expect(choisirPalierEroom(null, poids)).toBe("T0");
  });

  it("limite la page suivante aux deux tiers du poids réellement mesuré", () => {
    expect(budgetEroom(900_000)).toBe(600_000);
    expect(choisirPalierEroom(900_000, poids)).toBe("T1");
    expect(poidsConformeEroom(600_000, 900_000)).toBe(true);
    expect(poidsConformeEroom(600_001, 900_000)).toBe(false);
  });

  it("maintient le seuil comme plancher après réduction", () => {
    expect(budgetEroom(24_000)).toBe(SEUIL_EROOM_OCTETS);
    expect(choisirPalierEroom(24_000, poids)).toBe("T8");
    expect(poidsConformeEroom(SEUIL_EROOM_OCTETS, 24_000)).toBe(true);
    expect(poidsConformeEroom(SEUIL_EROOM_OCTETS + 1, 24_000)).toBe(false);
  });

  it("retombe sur T8 si aucun palier ne respecte le budget", () => {
    const poidsInaccessibles = { ...poids, T8: 30_000 };
    expect(choisirPalierEroom(30_001, poidsInaccessibles)).toBe("T8");
  });

  it("peut poursuivre la dégradation après avoir atteint le seuil", () => {
    const poidsLegers = { ...poids, T3: 18_000, T4: 17_000, T5: 16_000, T6: 15_000, T7: 14_000, T8: 13_000 };
    expect(choisirPalierEroom(18_000, poidsLegers, SEUIL_EROOM_OCTETS, "T3")).toBe("T3");
    expect(choisirPalierEroom(18_000, poidsLegers, SEUIL_EROOM_OCTETS, "T7")).toBe("T7");
  });

  it("respecte la règle sur une suite de poids décroissants jusqu'au seuil", () => {
    let precedent: number | null = null;
    for (let visite = 0; visite < 20; visite++) {
      const palier = choisirPalierEroom(precedent, poids);
      const courant = poids[palier];
      expect(poidsConformeEroom(courant, precedent)).toBe(true);
      precedent = courant;
    }
  });
});
