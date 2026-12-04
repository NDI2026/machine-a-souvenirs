import { describe, expect, it } from "vitest";
import { indexActif, pseudoAssaini, pseudoValide, salleIdDepuisChemin, urlSalle } from "./navigation";

describe("navigation", () => {
  it("lit l'id de salle dans l'URL", () => {
    expect(salleIdDepuisChemin("/salle/espace")).toBe("espace");
    expect(salleIdDepuisChemin("/salle/espace/")).toBe("espace");
    expect(salleIdDepuisChemin("/salle/")).toBeNull();
    expect(salleIdDepuisChemin("/autre/espace")).toBeNull();
  });

  it("construit l'URL d'une salle", () => {
    expect(urlSalle("zero")).toBe("/salle/zero");
  });

  it("calcule l'œuvre active selon le scroll", () => {
    expect(indexActif(0, 5)).toBe(0);
    expect(indexActif(1, 5)).toBe(4);
    expect(indexActif(0.5, 5)).toBe(2);
    expect(indexActif(2, 5)).toBe(4);
    expect(indexActif(-1, 5)).toBe(0);
    expect(indexActif(0.7, 1)).toBe(0);
    expect(indexActif(0.7, 0)).toBe(0);
  });

  it("valide le pseudo comme le serveur", () => {
    expect(pseudoValide("Clem_42")).toBe(true);
    expect(pseudoValide("Élodie")).toBe(true);
    expect(pseudoValide("   ")).toBe(false);
    expect(pseudoValide("<script>")).toBe(false);
    expect(pseudoValide("x".repeat(25))).toBe(false);
  });

  it("renvoie une copie assainie du pseudo, ou null", () => {
    expect(pseudoAssaini("  Clem_42 ")).toBe("Clem_42");
    expect(pseudoAssaini("Élodie")).toBe("Élodie");
    expect(pseudoAssaini("<script>")).toBeNull();
    expect(pseudoAssaini("   ")).toBeNull();
  });
});
