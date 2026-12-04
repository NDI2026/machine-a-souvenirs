import { describe, expect, it } from "vitest";
import { seqRng } from "../rng";
import type { QuestionDeRetour } from "./contenu";
import { SALLE_FACTICE_FUTURE, SALLE_FACTICE_REELLE } from "./fixtures";
import {
  decouperAuteurs,
  distance,
  evaluerLocalement,
  genererQuestionLocale,
  motsCles,
  normaliser,
  pointCouvert,
} from "./locale";

const q = (grille: string[], oeuvres = ["thalassa-7-2037"]): QuestionDeRetour => ({
  salleId: "factice-future",
  question: "Que capte la ferme Thalassa-7 ?",
  grille,
  oeuvres,
  source: "local",
});

describe("normalisation", () => {
  it("retire accents, majuscules et ponctuation", () => {
    expect(normaliser("Éléphant, ÇA va ? L'été !")).toBe("elephant ca va l ete");
  });

  it("garde les mots porteurs de sens et les nombres", () => {
    expect(motsCles("Le télescope de 2021 a vu les galaxies")).toEqual([
      "telescope",
      "2021",
      "galaxies",
    ]);
  });

  it("calcule une distance d'édition bornée", () => {
    expect(distance("telescope", "telescope")).toBe(0);
    expect(distance("telescope", "telescop")).toBe(1);
    expect(distance("telescope", "tlscp")).toBe(3);
    expect(distance("abcdef", "uvwxyz", 1)).toBe(2);
  });
});

describe("pointCouvert", () => {
  it("tolère les fautes d'orthographe", () => {
    expect(pointCouvert("Perseverance", "il était sous le rover persévérence")).toBe(true);
    expect(pointCouvert("algues brunes", "des alges brunnes")).toBe(true);
  });

  it("tolère le pluriel et les formes proches", () => {
    expect(pointCouvert("une ferme d'algue", "des fermes d'algues")).toBe(true);
  });

  it("n'accepte pas un autre nombre", () => {
    expect(pointCouvert("2037", "en 2038")).toBe(false);
    expect(pointCouvert("2037", "en 2037")).toBe(true);
  });

  it("ne valide jamais un point vide de sens", () => {
    expect(pointCouvert("de la", "de la")).toBe(false);
  });
});

describe("evaluerLocalement", () => {
  it("juste quand tous les points sont couverts, sans œuvre à revoir", () => {
    const v = evaluerLocalement(q(["412 000 tonnes", "CO2"]), "Elle capte 412 000 tonnes de CO2");
    expect(v).toMatchObject({ verdict: "juste", points_manquants: [], source: "local" });
    expect(v.oeuvre_a_revoir).toBeUndefined();
  });

  it("partiel quand il manque un point, avec l'œuvre à revoir", () => {
    const v = evaluerLocalement(q(["412 000 tonnes", "algues brunes"]), "des algues brunes");
    expect(v).toMatchObject({
      verdict: "partiel",
      points_couverts: ["algues brunes"],
      points_manquants: ["412 000 tonnes"],
      oeuvre_a_revoir: "thalassa-7-2037",
    });
  });

  it("à revoir quand rien ne correspond", () => {
    expect(evaluerLocalement(q(["algues brunes"]), "des panneaux solaires").verdict).toBe(
      "a_revoir",
    );
  });

  it("sans œuvre liée, pas d'œuvre à revoir", () => {
    expect(evaluerLocalement(q(["algues"], []), "rien").oeuvre_a_revoir).toBeUndefined();
  });

  it("une réponse de culture générale ne couvre pas un fait inventé", () => {
    const v = evaluerLocalement(
      q(["Ilka Varenne"]),
      "C'est sûrement une entreprise comme Total ou la Commission européenne",
    );
    expect(v.verdict).toBe("a_revoir");
  });
});

describe("genererQuestionLocale", () => {
  it("pose la question du quiz quand elle existe", () => {
    const question = genererQuestionLocale(SALLE_FACTICE_REELLE, seqRng([0, 0]));
    expect(question).toEqual({
      salleId: "factice-reelle",
      question: "Sous quel rover Ingenuity a-t-il voyagé jusqu'à Mars ?",
      grille: ["Perseverance"],
      oeuvres: ["ingenuity-2021"],
      source: "local",
    });
  });

  it("interroge sur l'année ou les auteurs, uniquement à partir du contenu", () => {
    const annee = genererQuestionLocale(SALLE_FACTICE_FUTURE, seqRng([1, 1]));
    expect(annee.question).toMatch(/pont vivant/);
    expect(annee.grille).toEqual(["2043"]);
    const auteurs = genererQuestionLocale(SALLE_FACTICE_FUTURE, seqRng([0, 2]));
    expect(auteurs.grille).toEqual([
      "Coopérative Brisemer",
      "dirigée par l'ingénieure Ilka Varenne",
    ]);
  });

  it("découpe les auteurs : citer un seul acteur donne déjà « partiel »", () => {
    expect(decouperAuteurs("NASA, ESA et CSA")).toEqual(["NASA", "ESA", "CSA"]);
    expect(decouperAuteurs("Une seule équipe")).toEqual(["Une seule équipe"]);
    expect(decouperAuteurs(" , ")).toEqual([" , "]);
    const q = genererQuestionLocale(SALLE_FACTICE_REELLE, seqRng([1, 2]));
    const nasa = { ...q, grille: decouperAuteurs("NASA, ESA et CSA") };
    expect(evaluerLocalement(nasa, "en 2021, par la NASA").verdict).toBe("partiel");
  });

  it("se rabat sur les auteurs quand l'œuvre n'a pas de quiz", () => {
    expect(genererQuestionLocale(SALLE_FACTICE_REELLE, seqRng([1, 0])).question).toMatch(
      /Qui est à l'origine de « Philae/,
    );
  });

  it("reste utilisable pour une salle encore vide", () => {
    const vide = { id: "x", nom: "Salle vide", oeuvres: [] };
    expect(genererQuestionLocale(vide, seqRng([0]))).toMatchObject({
      question: "Qu'avez-vous retenu de la salle Salle vide ?",
      oeuvres: [],
    });
  });
});
