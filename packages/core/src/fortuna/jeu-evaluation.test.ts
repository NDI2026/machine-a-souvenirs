import { describe, expect, it } from "vitest";
import { seqRng } from "../rng";
import { creerCroupiereLocale, type Croupiere } from "./croupiere";
import { JEU_EVALUATION, bilan, evaluerJeu, rapport } from "./jeu-evaluation";

describe("jeu d'évaluation de Fortuna", () => {
  it("couvre 2 salles réelles et 2 futures, avec tous les types de réponses", () => {
    const questions = new Set(JEU_EVALUATION.map((c) => c.question.question));
    expect(questions.size).toBe(4);
    const types = new Set(JEU_EVALUATION.map((c) => c.type));
    expect(types.size).toBe(8);
    const futures = JEU_EVALUATION.filter((c) => c.salle.id === "factice-future");
    expect(futures.some((c) => c.type === "connaissances extérieures")).toBe(true);
  });

  it("chaque œuvre visée existe dans sa salle", () => {
    for (const c of JEU_EVALUATION) {
      const ids = c.salle.oeuvres.map((o) => o.id);
      expect(c.question.oeuvres.every((id) => ids.includes(id))).toBe(true);
    }
  });

  it("référence sans LLM : aucun faux « juste », aucune erreur", async () => {
    const resultats = await evaluerJeu(creerCroupiereLocale(seqRng([0])));
    const b = bilan(resultats);
    expect(b.fauxJustes).toBe(0);
    expect(b.erreurs).toBe(0);
    expect(b.conformes).toBeGreaterThan(b.total / 2);
  });

  it("compte les erreurs et mesure le temps", async () => {
    const enPanne: Croupiere = {
      genererQuestion: () => Promise.reject(new Error("panne")),
      evaluer: () => Promise.reject(new Error("panne")),
    };
    let t = 0;
    const resultats = await evaluerJeu(enPanne, JEU_EVALUATION.slice(0, 2), () => (t += 5));
    expect(bilan(resultats)).toEqual({
      total: 2,
      conformes: 0,
      fauxJustes: 0,
      erreurs: 2,
      msMoyen: 5,
    });
  });

  it("repère un modèle crédule (faux « juste ») et l'affiche", async () => {
    const credule: Croupiere = {
      genererQuestion: () => Promise.reject(new Error("inutile")),
      evaluer: async () => ({
        verdict: "juste",
        points_couverts: [],
        points_manquants: [],
        feedback: "Bravo",
        source: "ia",
      }),
    };
    const resultats = await evaluerJeu(credule);
    const b = bilan(resultats);
    expect(b.fauxJustes).toBe(JEU_EVALUATION.filter((c) => c.attendu === "a_revoir").length);
    const texte = rapport("crédule", resultats);
    expect(texte).toMatch(/^=== crédule/);
    expect(texte).toContain("XX ");
    expect(texte).toContain(`faux « juste » : ${b.fauxJustes}`);
  });

  it("bilan d'une liste vide", () => {
    expect(bilan([]).msMoyen).toBe(0);
  });
});
