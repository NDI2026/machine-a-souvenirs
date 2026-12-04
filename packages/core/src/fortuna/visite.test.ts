import { describe, expect, it } from "vitest";
import type { QuestionDeRetour } from "./contenu";
import {
  HISTORIQUE_MAX,
  TransitionInvalide,
  enregistrerReponse,
  entrer,
  etatInitial,
  lancer,
  poserQuestion,
  sortir,
} from "./visite";

const question = (salleId: string): QuestionDeRetour => ({
  salleId,
  question: "Qu'avez-vous retenu ?",
  grille: ["un point"],
  oeuvres: [],
  source: "local",
});

describe("suivi de visite", () => {
  it("parcourt la boucle HALL → ROULETTE → SALLE → HALL", () => {
    let e = etatInitial();
    expect(e.lieu).toEqual({ type: "hall" });
    e = lancer(e, "espace");
    expect(e.lieu).toEqual({ type: "roulette", salleTiree: "espace" });
    e = entrer(e, "espace");
    expect(e.lieu).toEqual({ type: "salle", salleId: "espace" });
    e = sortir(e);
    expect(e.lieu).toEqual({ type: "hall" });
    expect(e.derniereSalleQuittee).toBe("espace");
  });

  it("permet l'accès direct à une salle depuis le hall, sans roulette", () => {
    expect(entrer(etatInitial(), "planete").lieu).toEqual({ type: "salle", salleId: "planete" });
  });

  it("permet de relancer la roulette sans répondre : la question reste en attente", () => {
    let e = sortir(entrer(etatInitial(), "espace"));
    e = poserQuestion(e, question("espace"));
    e = lancer(lancer(e, "planete"), "mobilite");
    expect(e.lieu).toEqual({ type: "roulette", salleTiree: "mobilite" });
    expect(e.question?.salleId).toBe("espace");
  });

  it("remplace la question à la sortie de la salle suivante", () => {
    let e = poserQuestion(sortir(entrer(etatInitial(), "espace")), question("espace"));
    e = sortir(entrer(e, "planete"));
    e = poserQuestion(e, question("planete"));
    expect(e.question?.salleId).toBe("planete");
  });

  it("refuse les transitions invalides", () => {
    expect(() => sortir(etatInitial())).toThrow(TransitionInvalide);
    expect(() => lancer(entrer(etatInitial(), "espace"), "planete")).toThrow(/SALLE/);
    expect(() => poserQuestion(entrer(etatInitial(), "espace"), question("espace"))).toThrow(
      TransitionInvalide,
    );
  });

  it("refuse une question qui ne porte pas sur la dernière salle quittée", () => {
    const e = sortir(entrer(etatInitial(), "espace"));
    expect(() => poserQuestion(e, question("planete"))).toThrow(RangeError);
  });

  it("enregistre les réponses sans score, et la question reste ouverte pour réessayer", () => {
    let e = poserQuestion(sortir(entrer(etatInitial(), "espace")), question("espace"));
    e = enregistrerReponse(e, "Je ne sais plus", "a_revoir", 10);
    e = enregistrerReponse(e, "Le télescope James Webb", "juste", 20);
    expect(e.historique).toEqual([
      { salleId: "espace", reponse: "Je ne sais plus", verdict: "a_revoir", le: 10 },
      { salleId: "espace", reponse: "Le télescope James Webb", verdict: "juste", le: 20 },
    ]);
    expect(e.question).not.toBeNull();
    expect(Object.keys(e)).not.toContain("score");
  });

  it("borne l'historique", () => {
    let e = poserQuestion(sortir(entrer(etatInitial(), "espace")), question("espace"));
    for (let i = 0; i < HISTORIQUE_MAX + 5; i++) e = enregistrerReponse(e, `r${i}`, "partiel", i);
    expect(e.historique).toHaveLength(HISTORIQUE_MAX);
    expect(e.historique[0]?.reponse).toBe("r5");
  });

  it("refuse d'enregistrer une réponse sans question", () => {
    expect(() => enregistrerReponse(etatInitial(), "x", "juste", 0)).toThrow(RangeError);
  });
});
