import { describe, expect, it } from "vitest";
import {
  OEUVRES_BRUTES,
  SALLE_IDS,
  chargerCatalogue,
  fichierModele,
  getOeuvre,
  getOeuvres,
  getSalle,
  getSalles,
} from "./index";

const oeuvreValide = {
  id: "test-2020",
  salle: "espace",
  annee: 2020,
  titre: "Test",
  statut: "reel",
  auteurs: "Équipe",
  resume: "Résumé",
  description: "Description",
  pourquoi: "Pourquoi",
  carte: { rarete: "rare", impact: 5, audace: 5, eco: 5 },
  alt: "Texte alternatif",
};

describe("contenu réel du musée", () => {
  it("se charge sans erreur", () => {
    expect(() => chargerCatalogue()).not.toThrow();
  });

  it("contient les 7 salles, dont une seule secrète", () => {
    expect(
      getSalles()
        .map((s) => s.id)
        .sort(),
    ).toEqual([...SALLE_IDS].sort());
    expect(getSalles().filter((s) => s.secrete)).toHaveLength(1);
  });

  it("a au moins une œuvre par salle", () => {
    for (const id of SALLE_IDS) expect(getOeuvres(id).length).toBeGreaterThan(0);
  });

  it("a un fichier d'œuvres par salle", () => {
    expect(Object.keys(OEUVRES_BRUTES).sort()).toEqual([...SALLE_IDS].sort());
  });

  it("trie les œuvres par année", () => {
    const annees = getOeuvres("espace").map((o) => o.annee);
    expect(annees).toEqual([...annees].sort((a, b) => a - b));
  });

  it("retrouve une salle et une œuvre par id", () => {
    expect(getSalle("espace")?.nom).toBe("Espace");
    expect(getSalle("inconnue")).toBeUndefined();
    expect(getOeuvre("jwst-2021")?.salle).toBe("espace");
    expect(getOeuvre("inconnue")).toBeUndefined();
  });

  it("déduit le fichier 3D d'une œuvre", () => {
    const jwst = getOeuvre("jwst-2021")!;
    expect(fichierModele(jwst)).toBe("jwst-2021.glb");
    expect(fichierModele({ ...jwst, modele: "autre.glb" })).toBe("autre.glb");
  });
});

describe("validation du contenu", () => {
  const salles = getSalles();

  it("accepte une œuvre valide", () => {
    const { oeuvres } = chargerCatalogue(salles, { espace: [oeuvreValide] });
    expect(oeuvres[0]?.quiz).toEqual([]);
  });

  it("refuse une année hors 2006-2046 en citant le fichier", () => {
    expect(() => chargerCatalogue(salles, { espace: [{ ...oeuvreValide, annee: 1999 }] })).toThrow(
      /espace\.json[\s\S]*annee/,
    );
  });

  it("refuse un id qui n'est pas en kebab-case", () => {
    expect(() =>
      chargerCatalogue(salles, { espace: [{ ...oeuvreValide, id: "Mon Oeuvre" }] }),
    ).toThrow(/kebab-case/);
  });

  it("refuse une œuvre rangée dans le mauvais fichier", () => {
    expect(() => chargerCatalogue(salles, { planete: [oeuvreValide] })).toThrow(/planete\.json/);
  });

  it("refuse les identifiants en double", () => {
    expect(() =>
      chargerCatalogue(salles, { espace: [oeuvreValide, { ...oeuvreValide, titre: "Bis" }] }),
    ).toThrow(/double/);
  });

  it("refuse une œuvre dont la salle n'est pas déclarée", () => {
    const sansEspace = salles.filter((s) => s.id !== "espace");
    expect(() => chargerCatalogue(sansEspace, { espace: [oeuvreValide] })).toThrow(
      /salle inconnue/,
    );
  });

  it("refuse un quiz dont la bonne réponse n'existe pas", () => {
    const quiz = [{ q: "?", choix: ["a", "b"], bonne: 5 }];
    expect(() => chargerCatalogue(salles, { espace: [{ ...oeuvreValide, quiz }] })).toThrow(
      /bonne/,
    );
  });
});
