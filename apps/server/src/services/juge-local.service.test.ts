import { describe, expect, it } from "vitest";
import type { ReponseAJuger } from "../models/questionnaire.model";
import { creerJugeLocal, normaliser, reponseJuste } from "./juge-local.service";

describe("normaliser", () => {
  it("retire accents, majuscules et ponctuation", () => {
    expect(normaliser("  L'Accord de Paris, COP21 !")).toBe("l accord de paris cop21");
    expect(normaliser("Événement")).toBe("evenement");
  });
});

describe("reponseJuste", () => {
  it.each([
    ["2039", "2039"],
    ["30 novembre 2022", "2022"],
    ["30 novembre 2022", "le 30 nov. 2022"],
    ["Tarana Burke", "burke"],
    ["Tarana Burke", "Tarana Burk"],
    ["Ludwig Guttmann", "guttman"],
    ["NASA et Johns Hopkins APL", "la NASA"],
    ["Conseil de l'Europe", "conseil de l europe"],
    ["Collaboration Event Horizon Telescope (EHT)", "EHT"],
  ])("« %s » accepte « %s »", (attendue, texte) => {
    expect(reponseJuste(attendue, texte)).toBe(true);
  });

  it.each([
    ["2039", "2038"],
    ["30 novembre 2022", "novembre"],
    ["30 novembre 2022", "2021"],
    ["2014", "2014 ou 2015"],
    ["Tarana Burke", "Alyssa Milano"],
    ["Satoshi Nakamoto", "les"],
    ["Satoshi Nakamoto", "   "],
    ["NASA et Johns Hopkins APL", "ESA"],
  ])("« %s » refuse « %s »", (attendue, texte) => {
    expect(reponseJuste(attendue, texte)).toBe(false);
  });
});

describe("creerJugeLocal", () => {
  it("rend un verdict par identifiant, sans appel réseau", async () => {
    const oeuvre = { titre: "Œ", statut: "reel", description: "D.", pourquoi: "P." } as const;
    const reponses: ReponseAJuger[] = [
      { id: "a#0", question: "Quand ?", attendue: "2015", texte: "2015", oeuvre },
      { id: "b#1", question: "Qui ?", attendue: "Tarana Burke", texte: "Personne", oeuvre },
    ];
    const verdicts = await creerJugeLocal().juger(reponses);
    expect([...verdicts]).toEqual([
      ["a#0", true],
      ["b#1", false],
    ]);
  });
});
