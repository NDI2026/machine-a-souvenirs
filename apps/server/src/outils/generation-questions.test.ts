import { describe, expect, it, vi } from "vitest";
import type { ClientAzure } from "../services/azure.client";
import {
  FORMAT_QUESTIONS,
  QUESTIONS_PAR_OEUVRE,
  SortieQuestionsSchema,
  genererQuestions,
  oeuvresATraiter,
  promptQuestions,
  type CartelEquipe,
  type SalleBrute,
} from "./generation-questions";

const cartel = (surcharge: Partial<CartelEquipe> = {}): CartelEquipe => ({
  nom: "La première image d'un trou noir",
  annee: 2019,
  statut: "reel",
  auteurs: "Collaboration EHT",
  description: "Huit observatoires reliés photographient M87*.",
  pourquoi: "Elle rend visible l'invisible.",
  ...surcharge,
});

const clientQuiRenvoie = (questions: { q: string; reponse: string }[]): ClientAzure => ({
  json: vi.fn(async (_messages, _format, validation) => validation.parse({ questions })),
});

describe("promptQuestions", () => {
  it("donne le cartel seul, avec ses règles, et l'étiquette réel / fiction", () => {
    const [systeme, user] = promptQuestions(cartel());
    expect(systeme?.content).toContain(`Rédige ${QUESTIONS_PAR_OEUVRE} questions ouvertes`);
    expect(systeme?.content).toMatch(/UNIQUEMENT dans le cartel/);
    expect(user?.content).toContain("Œuvre [FAIT RÉEL] : La première image d'un trou noir");
    expect(user?.content).toContain("Auteurs : Collaboration EHT");
    expect(user?.content).toContain("Description : Huit observatoires");
  });

  it("marque les fictions et omet les auteurs absents", () => {
    const [, futur] = promptQuestions(cartel({ statut: "futur", auteurs: undefined }));
    expect(futur?.content).toContain("[SOUVENIR DU FUTUR (fiction)]");
    expect(futur?.content).not.toContain("Auteurs");
    const [, corrompu] = promptQuestions(cartel({ statut: "corrompu" }));
    expect(corrompu?.content).toContain("[ARCHIVE CORROMPUE (fiction)]");
  });
});

describe("FORMAT_QUESTIONS et SortieQuestionsSchema", () => {
  it("impose un schéma strict", () => {
    expect(FORMAT_QUESTIONS.schema).toMatchObject({
      additionalProperties: false,
      required: ["questions"],
    });
  });

  it("refuse une liste vide ou une réponse vide", () => {
    expect(SortieQuestionsSchema.safeParse({ questions: [] }).success).toBe(false);
    expect(SortieQuestionsSchema.safeParse({ questions: [{ q: "?", reponse: " " }] }).success).toBe(
      false,
    );
  });
});

describe("genererQuestions", () => {
  it("renvoie les questions du modèle, sans doublon et au plus trois", async () => {
    const client = clientQuiRenvoie([
      { q: "Combien d'observatoires ?", reponse: "Huit" },
      { q: "combien d'observatoires ?", reponse: "8" },
      { q: "Quel trou noir ?", reponse: "M87*" },
      { q: "Qui ?", reponse: "EHT" },
      { q: "Quand ?", reponse: "2019" },
    ]);

    const questions = await genererQuestions(client, cartel());

    expect(questions).toEqual([
      { q: "Combien d'observatoires ?", reponse: "Huit" },
      { q: "Quel trou noir ?", reponse: "M87*" },
      { q: "Qui ?", reponse: "EHT" },
    ]);
    expect(client.json).toHaveBeenCalledWith(
      promptQuestions(cartel()),
      FORMAT_QUESTIONS,
      SortieQuestionsSchema,
    );
  });
});

describe("oeuvresATraiter", () => {
  const fichier: SalleBrute[] = [
    {
      nom: "Espace",
      oeuvres: [
        cartel({ nom: "A" }),
        { ...cartel({ nom: "B" }), questions: [{ q: "?", reponse: "!" }] },
        { ...cartel({ nom: "C" }), questions: [] },
      ],
    },
    { nom: "Loisirs", oeuvres: [cartel({ nom: "D" })] },
  ];

  it("garde les œuvres sans questions, de toutes les salles ou d'une seule", () => {
    expect(oeuvresATraiter(fichier).map((o) => o.nom)).toEqual(["A", "C", "D"]);
    expect(oeuvresATraiter(fichier, " espace ").map((o) => o.nom)).toEqual(["A", "C"]);
    expect(oeuvresATraiter(fichier, "Inconnue")).toEqual([]);
  });
});
