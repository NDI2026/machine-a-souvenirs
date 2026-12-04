import { describe, expect, it } from "vitest";
import { getOeuvre, getOeuvres, getSalles } from "@mas/content";
import { lireChoix, normaliserTexte, questionDe, verifier } from "./quiz.service";

const trouNoir = getOeuvre("trou-noir-2019")!;

describe("quiz des œuvres (contenu de l'équipe)", () => {
  it("chaque œuvre du musée a au moins une question", () => {
    for (const salle of getSalles()) {
      for (const oeuvre of getOeuvres(salle.id)) expect(questionDe(oeuvre)).not.toBeNull();
    }
  });

  it("donne la question demandée, numérotée à partir de 1", () => {
    const premiere = questionDe(trouNoir)!;
    expect(premiere.q).toBe(trouNoir.quiz[0]!.q);
    expect(premiere).toMatchObject({ numero: 1, total: trouNoir.quiz.length });
    expect(questionDe(trouNoir, 2)!.q).toBe(trouNoir.quiz[1]!.q);
    for (const hors of [0, -1, 1.5, Number.NaN, trouNoir.quiz.length + 1]) {
      expect(questionDe(trouNoir, hors)).toBeNull();
    }
  });

  it("lit une lettre, un numéro ou le texte d'un choix", () => {
    const choix = ["Sagittarius A*", "M87*", "Cygnus X-1"];
    for (const reponse of ["b", "B", " b) ", "2", "m87", "M87*"]) {
      expect(lireChoix(reponse, choix), reponse).toBe(1);
    }
    for (const reponse of ["", "d", "4", "0", "une galaxie"]) {
      expect(lireChoix(reponse, choix), reponse).toBeNull();
    }
  });

  it("juge une réponse juste ou fausse, et ne juge pas une réponse illisible", () => {
    const question = questionDe(trouNoir)!;
    const bonne = "abc"[question.bonne]!;
    const fausse = "abc"[(question.bonne + 1) % 3]!;
    expect(verifier(question, bonne)).toMatchObject({ juste: true, choisie: question.bonne });
    expect(verifier(question, fausse)).toMatchObject({ juste: false });
    expect(verifier(question, "z")).toBeNull();
  });

  it("normalise sans accents ni ponctuation", () => {
    expect(normaliserTexte("  Planète & Énergie ")).toBe("planete energie");
  });
});
