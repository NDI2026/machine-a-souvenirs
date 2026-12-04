import { describe, expect, it } from "vitest";
import { idDepuisImage, versId } from "../models/catalogue.model";
import {
  creerCatalogueService,
  lireFichierCatalogue,
  MAX_OEUVRES_PAR_SALLE,
  MAX_SALLES,
} from "./catalogue.service";

const oeuvre = (image: string) => ({
  nom: "Œuvre",
  image,
  annee: 2020,
  statut: "reel" as const,
  pourquoi: "Parce que.",
  description: "Une description.",
  quiz: [],
});

describe("identifiants", () => {
  it("tire un id lisible d'un nom ou d'une image", () => {
    expect(versId("Planète & Énergie")).toBe("planete-energie");
    expect(versId("  Société  ")).toBe("societe");
    expect(versId("!!!")).toBe("");
    expect(idDepuisImage("dart-2022.png")).toBe("dart-2022");
    expect(idDepuisImage("sans-extension")).toBe("sans-extension");
  });
});

describe("lecture du fichier de contenu", () => {
  it("indique la salle et l'œuvre fautives", () => {
    const brut = [{ nom: "Espace", oeuvres: [{ "chemin de l'image": "a.png", annee: 1900 }] }];
    expect(() => lireFichierCatalogue(brut)).toThrow(/Œuvre n°1 de la salle « Espace »/);
  });

  it("refuse un catalogue initial incohérent", () => {
    const salle = { nom: "A", oeuvres: [oeuvre("x-1.png")] };
    expect(() => creerCatalogueService([salle, { ...salle, nom: "B" }])).toThrow(/x-1/);
  });
});

describe("bornes du catalogue", () => {
  it(`au plus ${MAX_SALLES} salles`, () => {
    const catalogue = creerCatalogueService();
    for (let i = 0; i < MAX_SALLES; i++) {
      expect(catalogue.creerSalle({ nom: `Salle ${i}`, oeuvres: [] }).ok).toBe(true);
    }
    expect(catalogue.creerSalle({ nom: "De trop", oeuvres: [] })).toMatchObject({
      ok: false,
      raison: "conflit",
    });
  });

  it(`au plus ${MAX_OEUVRES_PAR_SALLE} œuvres par salle`, () => {
    const catalogue = creerCatalogueService([{ nom: "A", oeuvres: [] }]);
    for (let i = 0; i < MAX_OEUVRES_PAR_SALLE; i++) {
      expect(catalogue.creerOeuvre("a", oeuvre(`o-${i}.png`)).ok).toBe(true);
    }
    expect(catalogue.creerOeuvre("a", oeuvre("o-de-trop.png")).ok).toBe(false);
  });
});
