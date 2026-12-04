import { describe, expect, it, vi } from "vitest";
import { SortieIAInvalide, type QuestionDeRetour } from "@mas/core/fortuna";
import { SALLE_FACTICE_FUTURE } from "@mas/core/fortuna/fixtures";
import {
  ErreurLlm,
  configLlmDepuisEnv,
  creerCroupiereLlm,
  decrireLlm,
  type ConfigLlm,
} from "./croupiere-llm.service";

const AZURE: ConfigLlm = {
  fournisseur: "azure",
  endpoint: "https://fortuna.openai.azure.com",
  cle: "cle-de-test",
  deploiement: "gpt-4o-mini",
  version: "2024-10-21",
  delaiMs: 1000,
};

/** Qwen servi en local par Ollama : API compatible OpenAI, sans clé. */
const QWEN_LOCAL: ConfigLlm = {
  fournisseur: "openai",
  url: "http://localhost:11434/v1",
  modele: "qwen2.5:7b",
  delaiMs: 1000,
};

const Q: QuestionDeRetour = {
  salleId: "factice-future",
  question: "Combien de CO2 la ferme Thalassa-7 capte-t-elle ?",
  grille: ["412 000 tonnes de CO2 par an"],
  oeuvres: ["thalassa-7-2037"],
  source: "ia",
};

/** Une réponse /chat/completions dont le contenu est `contenu`. */
const reponseLlm = (contenu: unknown, status = 200) =>
  new Response(JSON.stringify({ choices: [{ message: { content: contenu } }] }), { status });

function fauxFetch(...reponses: (Response | Error)[]) {
  return vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => {
    const r = reponses.shift();
    if (!r) throw new Error("Aucune réponse prévue");
    if (r instanceof Error) throw r;
    return r;
  });
}

const QUESTION_OK = JSON.stringify({
  question: "Que capte la ferme Thalassa-7 chaque année ?",
  grille: ["412 000 tonnes", "CO2"],
  oeuvres: ["thalassa-7-2037"],
});

const corpsEnvoye = (fetch: ReturnType<typeof fauxFetch>, appel = 0) =>
  JSON.parse(String(fetch.mock.calls[appel]![1]!.body));

describe("configLlmDepuisEnv", () => {
  it("sans configuration : pas de modèle (Fortuna sans LLM)", () => {
    expect(configLlmDepuisEnv({})).toBeUndefined();
    expect(configLlmDepuisEnv({ FORTUNA_LLM_URL: "http://x" })).toBeUndefined();
    expect(configLlmDepuisEnv({ AZURE_OPENAI_ENDPOINT: "https://x" })).toBeUndefined();
  });

  it("API compatible OpenAI (Qwen…) : prioritaire, clé facultative", () => {
    expect(
      configLlmDepuisEnv({
        FORTUNA_LLM_URL: " http://localhost:11434/v1/ ",
        FORTUNA_LLM_MODELE: "qwen2.5:7b",
        AZURE_OPENAI_ENDPOINT: "https://ignore.openai.azure.com",
        AZURE_OPENAI_API_KEY: "k",
        AZURE_OPENAI_DEPLOYMENT: "d",
      }),
    ).toEqual({ ...QWEN_LOCAL, delaiMs: 8000 });
    expect(
      configLlmDepuisEnv({
        FORTUNA_LLM_URL: "https://dashscope-intl.aliyuncs.com/compatible-mode/v1",
        FORTUNA_LLM_MODELE: "qwen-plus",
        FORTUNA_LLM_CLE: "sk-test",
        FORTUNA_LLM_DELAI_MS: "15000",
      }),
    ).toMatchObject({ fournisseur: "openai", cle: "sk-test", delaiMs: 15000 });
  });

  it("Azure : retire les / finaux et prend une version par défaut", () => {
    expect(
      configLlmDepuisEnv({
        AZURE_OPENAI_ENDPOINT: "https://fortuna.openai.azure.com//",
        AZURE_OPENAI_API_KEY: "cle-de-test",
        AZURE_OPENAI_DEPLOYMENT: "gpt-4o-mini",
        AZURE_OPENAI_API_VERSION: "",
        FORTUNA_LLM_DELAI_MS: "pas un nombre",
      }),
    ).toEqual({ ...AZURE, delaiMs: 8000 });
  });

  it("décrit le modèle configuré", () => {
    expect(decrireLlm(QWEN_LOCAL)).toBe("qwen2.5:7b via http://localhost:11434/v1");
    expect(decrireLlm(AZURE)).toBe("Azure gpt-4o-mini via https://fortuna.openai.azure.com");
  });
});

describe("croupière LLM", () => {
  it("Qwen local : /chat/completions, modèle dans le corps, sans en-tête de clé", async () => {
    const fetch = fauxFetch(reponseLlm(QUESTION_OK));
    const c = creerCroupiereLlm(QWEN_LOCAL, { fetch, genererNonce: () => "n" });
    expect(await c.genererQuestion(SALLE_FACTICE_FUTURE)).toMatchObject({ source: "ia" });
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe("http://localhost:11434/v1/chat/completions");
    expect(init!.headers).toEqual({ "content-type": "application/json" });
    expect(corpsEnvoye(fetch)).toMatchObject({
      model: "qwen2.5:7b",
      response_format: { type: "json_object" },
    });
  });

  it("clé d'API compatible OpenAI : en-tête Bearer", async () => {
    const fetch = fauxFetch(reponseLlm(QUESTION_OK));
    const c = creerCroupiereLlm(
      { ...QWEN_LOCAL, cle: "sk-test" },
      { fetch, genererNonce: () => "n" },
    );
    await c.genererQuestion(SALLE_FACTICE_FUTURE);
    expect((fetch.mock.calls[0]![1]!.headers as Record<string, string>).authorization).toBe(
      "Bearer sk-test",
    );
  });

  it("Azure : URL de déploiement et clé en en-tête api-key", async () => {
    const fetch = fauxFetch(reponseLlm(QUESTION_OK));
    const c = creerCroupiereLlm(AZURE, { fetch, genererNonce: () => "n" });
    await c.genererQuestion(SALLE_FACTICE_FUTURE);
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe(
      "https://fortuna.openai.azure.com/openai/deployments/gpt-4o-mini/chat/completions?api-version=2024-10-21",
    );
    expect((init!.headers as Record<string, string>)["api-key"]).toBe("cle-de-test");
    expect(corpsEnvoye(fetch)).not.toHaveProperty("model");
    expect(corpsEnvoye(fetch).messages[1].content).not.toContain("ingenuity");
  });

  it("ignore la réflexion <think>…</think> des modèles qui raisonnent (Qwen3)", async () => {
    const fetch = fauxFetch(reponseLlm(`<think>Je propose {grille}…</think>\n${QUESTION_OK}`));
    const c = creerCroupiereLlm(QWEN_LOCAL, { fetch, genererNonce: () => "n" });
    expect((await c.genererQuestion(SALLE_FACTICE_FUTURE)).grille).toEqual([
      "412 000 tonnes",
      "CO2",
    ]);
  });

  it("JSON invalide : une seule nouvelle tentative", async () => {
    const fetch = fauxFetch(reponseLlm("pas du json"), reponseLlm(QUESTION_OK));
    const c = creerCroupiereLlm(QWEN_LOCAL, { fetch, genererNonce: () => "n" });
    await expect(c.genererQuestion(SALLE_FACTICE_FUTURE)).resolves.toMatchObject({ source: "ia" });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("JSON invalide deux fois : l'erreur remonte (le repli prendra le relais)", async () => {
    const fetch = fauxFetch(reponseLlm("{}"), reponseLlm("{}"), reponseLlm(QUESTION_OK));
    const c = creerCroupiereLlm(QWEN_LOCAL, { fetch, genererNonce: () => "n" });
    await expect(c.genererQuestion(SALLE_FACTICE_FUTURE)).rejects.toThrow(SortieIAInvalide);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["statut HTTP en erreur", reponseLlm(QUESTION_OK, 429)],
    ["réponse sans contenu", reponseLlm(null)],
    ["réseau coupé ou délai dépassé", new DOMException("trop long", "TimeoutError")],
  ])("%s : ErreurLlm, sans nouvelle tentative", async (_cas, reponse) => {
    const fetch = fauxFetch(reponse, reponseLlm(QUESTION_OK));
    const c = creerCroupiereLlm(QWEN_LOCAL, { fetch, genererNonce: () => "n" });
    await expect(c.genererQuestion(SALLE_FACTICE_FUTURE)).rejects.toThrow(ErreurLlm);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("évalue une réponse placée entre délimiteurs à identifiant aléatoire", async () => {
    const verdict = JSON.stringify({
      verdict: "juste",
      points_couverts: ["412 000 tonnes de CO2 par an"],
      points_manquants: [],
      feedback: "Exactement !",
      oeuvre_a_revoir: null,
    });
    const fetch = fauxFetch(reponseLlm(verdict));
    const c = creerCroupiereLlm(QWEN_LOCAL, { fetch, genererNonce: () => "f00d" });
    const v = await c.evaluer(Q, SALLE_FACTICE_FUTURE, "412 000 tonnes de CO2 par an");
    expect(v).toMatchObject({ verdict: "juste", feedback: "Exactement !", source: "ia" });
    expect(corpsEnvoye(fetch).temperature).toBe(0);
    expect(corpsEnvoye(fetch).messages[1].content).toContain("<reponse_visiteur_f00d>");
  });
});
