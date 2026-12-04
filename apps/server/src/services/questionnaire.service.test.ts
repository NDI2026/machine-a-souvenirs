import { describe, expect, it, vi } from "vitest";
import { seqRng } from "@mas/core";
import type { Oeuvre, Salle } from "@mas/content";
import { ErreurAzure } from "./azure.client";
import type { Juge, ReponseAJuger } from "./juge-ia.service";
import type { MuseeService } from "./musee.service";
import { creerQuestionnaireService, tirerSansRemise } from "./questionnaire.service";

const oeuvre = (id: string, n: number): Oeuvre =>
  ({
    id,
    titre: `Titre ${id}`,
    statut: "reel",
    description: "D.",
    pourquoi: "P.",
    questions: Array.from({ length: n }, (_, i) => ({
      q: `${id} Q${i} ?`,
      reponse: `${id} R${i}`,
    })),
  }) as unknown as Oeuvre;

const salle = { id: "espace", nom: "Espace" } as Salle;
const musee = (oeuvres: Oeuvre[]): MuseeService => ({
  listerSalles: () => [salle],
  trouverSalle: (id) => (id === "espace" ? salle : undefined),
  oeuvresDeSalle: () => oeuvres,
  trouverOeuvre: () => undefined,
});

const jugeQui = (verdicts: Record<string, boolean>): Juge => ({
  juger: vi.fn(
    async (reponses: ReponseAJuger[]) =>
      new Map(reponses.map((r) => [r.id, verdicts[r.id] ?? false])),
  ),
});

describe("tirerSansRemise", () => {
  it("tire n éléments distincts avec le RNG, et pas plus qu'il n'y en a", () => {
    expect(tirerSansRemise(["a", "b", "c", "d"], 2, seqRng([3, 0]))).toEqual(["d", "b"]);
    expect(tirerSansRemise(["a", "b"], 5, seqRng([0])).sort()).toEqual(["a", "b"]);
    expect(tirerSansRemise([], 3, seqRng([0]))).toEqual([]);
  });
});

describe("creerQuestionnaireService.tirer", () => {
  it("pose 3 questions distinctes de la salle, sans les réponses", () => {
    const service = creerQuestionnaireService(
      musee([oeuvre("a", 3), oeuvre("b", 3)]),
      seqRng([0]),
      jugeQui({}),
    );
    const questions = service.tirer("espace")!;
    expect(questions).toHaveLength(3);
    expect(new Set(questions.map((q) => q.id)).size).toBe(3);
    expect(questions[0]).toEqual({
      id: "a#0",
      question: "a Q0 ?",
      oeuvre: { id: "a", titre: "Titre a" },
    });
    expect(JSON.stringify(questions)).not.toContain(" R");
  });

  it("pose moins de questions s'il n'y en a pas assez, et undefined pour une salle inconnue", () => {
    const service = creerQuestionnaireService(musee([oeuvre("a", 1)]), seqRng([0]), jugeQui({}));
    expect(service.tirer("espace")).toHaveLength(1);
    expect(service.tirer("nope")).toBeUndefined();
  });

  it("ne pose aucune question sans juge : la vérification serait impossible", () => {
    const service = creerQuestionnaireService(musee([oeuvre("a", 3)]), seqRng([0]), undefined);
    expect(service.tirer("espace")).toEqual([]);
    expect(service.tirer("nope")).toBeUndefined();
  });
});

describe("creerQuestionnaireService.verifier", () => {
  const oeuvres = [oeuvre("a", 2), oeuvre("b", 1)];

  it("fait juger les réponses et donne la bonne réponse seulement si c'est faux", async () => {
    const juge = jugeQui({ "a#0": true, "b#0": false });
    const service = creerQuestionnaireService(musee(oeuvres), seqRng([0]), juge);

    const resultat = await service.verifier("espace", {
      reponses: [
        { id: "a#0", texte: "  a R0 " },
        { id: "b#0", texte: "n'importe quoi" },
        { id: "a#1", texte: "   " },
      ],
    });

    expect(resultat).toEqual({
      type: "ok",
      resultats: [
        { id: "a#0", question: "a Q0 ?", juste: true },
        { id: "b#0", question: "b Q0 ?", juste: false, bonneReponse: "b R0" },
        { id: "a#1", question: "a Q1 ?", juste: false, bonneReponse: "a R1" },
      ],
    });
    // la réponse vide n'est pas envoyée à l'IA, les autres sont nettoyées
    const envoyees = vi.mocked(juge.juger).mock.calls[0]![0];
    expect(envoyees.map((r) => [r.id, r.texte, r.attendue])).toEqual([
      ["a#0", "a R0", "a R0"],
      ["b#0", "n'importe quoi", "b R0"],
    ]);
  });

  it("n'appelle pas l'IA si toutes les réponses sont vides, même sans juge", async () => {
    const service = creerQuestionnaireService(musee(oeuvres), seqRng([0]), undefined);
    const resultat = await service.verifier("espace", { reponses: [{ id: "a#0", texte: "" }] });
    expect(resultat).toEqual({
      type: "ok",
      resultats: [{ id: "a#0", question: "a Q0 ?", juste: false, bonneReponse: "a R0" }],
    });
  });

  it("répond indisponible sans juge, ou si Azure échoue", async () => {
    const corps = { reponses: [{ id: "a#0", texte: "x" }] };
    const sansJuge = creerQuestionnaireService(musee(oeuvres), seqRng([0]), undefined);
    expect(await sansJuge.verifier("espace", corps)).toEqual({ type: "indisponible" });

    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const enPanne: Juge = {
      juger: vi.fn().mockRejectedValue(new ErreurAzure("Azure a répondu 500")),
    };
    const service = creerQuestionnaireService(musee(oeuvres), seqRng([0]), enPanne);
    expect(await service.verifier("espace", corps)).toEqual({ type: "indisponible" });
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/500/));
    warn.mockRestore();
  });

  it("laisse remonter une erreur qui ne vient pas d'Azure", async () => {
    const casse: Juge = { juger: vi.fn().mockRejectedValue(new TypeError("bug")) };
    const service = creerQuestionnaireService(musee(oeuvres), seqRng([0]), casse);
    await expect(
      service.verifier("espace", { reponses: [{ id: "a#0", texte: "x" }] }),
    ).rejects.toThrow(TypeError);
  });

  it.each([
    [{ reponses: [] }, /mal formées/],
    [{ reponses: [{ id: "a#0", texte: "x".repeat(301) }] }, /mal formées/],
    [{ reponses: Array.from({ length: 4 }, () => ({ id: "a#0", texte: "x" })) }, /mal formées/],
    [{ reponses: [{ id: "zz#0", texte: "x" }] }, /Question inconnue : zz#0/],
    [
      {
        reponses: [
          { id: "a#0", texte: "x" },
          { id: "a#0", texte: "y" },
        ],
      },
      /en double/,
    ],
  ])("refuse un corps invalide (%#)", async (corps, message) => {
    const juge = jugeQui({});
    const service = creerQuestionnaireService(musee(oeuvres), seqRng([0]), juge);
    const resultat = await service.verifier("espace", corps);
    expect(resultat.type).toBe("invalide");
    expect(resultat.type === "invalide" && resultat.message).toMatch(message);
    expect(juge.juger).not.toHaveBeenCalled();
  });

  it("répond salle inconnue", async () => {
    const service = creerQuestionnaireService(musee(oeuvres), seqRng([0]), undefined);
    expect(await service.verifier("nope", {})).toEqual({ type: "salle_inconnue" });
  });
});
