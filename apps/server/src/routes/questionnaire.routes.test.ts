import { describe, expect, it, vi } from "vitest";
import { getOeuvres } from "@mas/content";
import { seqRng } from "@mas/core";
import { creerApp } from "../app";
import { LIMITES_PAR_DEFAUT } from "../models";
import type { Juge, ReponseAJuger } from "../services/juge-ia.service";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const lire = async (res: Response): Promise<any> => res.json();

const post = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "content-type": "application/json" },
  body: typeof body === "string" ? body : JSON.stringify(body),
});

const jugeToujoursJuste = (): Juge => ({
  juger: vi.fn(async (reponses: ReponseAJuger[]) => new Map(reponses.map((r) => [r.id, true]))),
});

// Une vraie question du contenu : le test suit les changements de salle.json.
const premiere = getOeuvres("espace").find((o) => o.questions.length > 0)!;
const idQuestion = `${premiere.id}#0`;

describe("GET /api/salles/:id/questionnaire", () => {
  it("pose 3 questions de la salle, sans les réponses attendues", async () => {
    const app = creerApp({ juge: jugeToujoursJuste(), rng: seqRng([0]) });
    const res = await app.request("/api/salles/espace/questionnaire");
    expect(res.status).toBe(200);
    const { questions } = await lire(res);
    expect(questions).toHaveLength(3);
    for (const q of questions) {
      expect(Object.keys(q).sort()).toEqual(["id", "oeuvre", "question"]);
    }
    const reponses = getOeuvres("espace").flatMap((o) => o.questions.map((q) => q.reponse));
    const texte = JSON.stringify(questions);
    for (const r of reponses) expect(texte).not.toContain(`"${r}"`);
  });

  it("ne pose aucune question sans Azure configuré", async () => {
    const res = await creerApp({ juge: undefined }).request("/api/salles/espace/questionnaire");
    expect(res.status).toBe(200);
    expect(await lire(res)).toEqual({ questions: [] });
  });

  it("répond 404 pour une salle inconnue", async () => {
    const res = await creerApp({ juge: undefined }).request("/api/salles/nope/questionnaire");
    expect(res.status).toBe(404);
  });
});

describe("POST /api/salles/:id/questionnaire", () => {
  it("renvoie le verdict du juge", async () => {
    const juge = jugeToujoursJuste();
    const app = creerApp({ juge });
    const res = await app.request(
      "/api/salles/espace/questionnaire",
      post({ reponses: [{ id: idQuestion, texte: "ma réponse" }] }),
    );
    expect(res.status).toBe(200);
    expect(await lire(res)).toEqual({
      resultats: [{ id: idQuestion, question: premiere.questions[0]!.q, juste: true }],
    });
    expect(juge.juger).toHaveBeenCalledOnce();
  });

  it("répond 503 sans Azure configuré", async () => {
    const res = await creerApp({ juge: undefined }).request(
      "/api/salles/espace/questionnaire",
      post({ reponses: [{ id: idQuestion, texte: "x" }] }),
    );
    expect(res.status).toBe(503);
    expect(await lire(res)).toEqual({ erreur: "Vérification indisponible" });
  });

  it("répond 404, 400 ou 413 selon le cas", async () => {
    const app = creerApp({ juge: jugeToujoursJuste() });
    const corps = { reponses: [{ id: idQuestion, texte: "x" }] };
    expect((await app.request("/api/salles/nope/questionnaire", post(corps))).status).toBe(404);
    expect((await app.request("/api/salles/espace/questionnaire", post("{oups"))).status).toBe(400);
    const inconnue = { reponses: [{ id: "autre#0", texte: "x" }] };
    expect((await app.request("/api/salles/espace/questionnaire", post(inconnue))).status).toBe(
      400,
    );
    const gros = { ...corps, bourrage: "x".repeat(LIMITES_PAR_DEFAUT.corpsQuestionnaireMaxOctets) };
    expect((await app.request("/api/salles/espace/questionnaire", post(gros))).status).toBe(413);
  });

  it("limite le nombre de vérifications (429)", async () => {
    const app = creerApp({
      juge: jugeToujoursJuste(),
      limites: { ...LIMITES_PAR_DEFAUT, questionnaire: { max: 1, fenetreMs: 60_000 } },
    });
    const corps = post({ reponses: [{ id: idQuestion, texte: "x" }] });
    expect((await app.request("/api/salles/espace/questionnaire", corps)).status).toBe(200);
    const encore = post({ reponses: [{ id: idQuestion, texte: "x" }] });
    expect((await app.request("/api/salles/espace/questionnaire", encore)).status).toBe(429);
  });
});
