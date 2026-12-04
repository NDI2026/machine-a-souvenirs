import { describe, expect, it } from "vitest";
import { indexActif, oeuvreVisee, salleIdDepuisChemin, urlSalle } from "./navigation";

describe("navigation", () => {
  it("trouve l'œuvre désignée par ?oeuvre= parmi les socles", () => {
    const oeuvres = [{ id: "a" }, { id: "b" }, { id: "c" }];
    expect(oeuvreVisee(oeuvres, "?oeuvre=b")).toBe(1);
    expect(oeuvreVisee(oeuvres, "?oeuvre=c", 2)).toBe(0);
    expect(oeuvreVisee(oeuvres, "?oeuvre=inconnue")).toBe(0);
    expect(oeuvreVisee(oeuvres, "")).toBe(0);
  });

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
});
