import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import {
  DELAI_AZURE_PAR_DEFAUT_MS,
  ErreurAzure,
  configAzureDepuisEnv,
  creerClientAzure,
  type ConfigAzure,
  type FormatJson,
} from "./azure.client";

const config: ConfigAzure = {
  endpoint: "https://exemple.services.ai.azure.com/openai/v1",
  cle: "cle-secrete",
  modele: "gpt-4.1-mini",
  delaiMs: 1000,
};
const format: FormatJson = { nom: "test", schema: { type: "object" } };
const Schema = z.object({ ok: z.boolean() });
const messages = [{ role: "user" as const, content: "Bonjour" }];

const reponse = (contenu: unknown, status = 200) =>
  new Response(JSON.stringify({ choices: [{ message: { content: contenu } }] }), { status });

describe("configAzureDepuisEnv", () => {
  const base = {
    AZURE_OPENAI_ENDPOINT: " https://x.services.ai.azure.com/openai/v1// ",
    AZURE_OPENAI_API_KEY: "k",
    AZURE_OPENAI_DEPLOYMENT: "gpt-4.1-mini",
  };

  it("lit l'endpoint sans / final, la clé, le déploiement et le délai par défaut", () => {
    expect(configAzureDepuisEnv(base)).toEqual({
      endpoint: "https://x.services.ai.azure.com/openai/v1",
      cle: "k",
      modele: "gpt-4.1-mini",
      delaiMs: DELAI_AZURE_PAR_DEFAUT_MS,
    });
  });

  it("prend un délai valide et ignore un délai invalide", () => {
    expect(configAzureDepuisEnv({ ...base, AZURE_OPENAI_TIMEOUT_MS: "3000" })?.delaiMs).toBe(3000);
    expect(configAzureDepuisEnv({ ...base, AZURE_OPENAI_TIMEOUT_MS: "-5" })?.delaiMs).toBe(
      DELAI_AZURE_PAR_DEFAUT_MS,
    );
  });

  it.each(["AZURE_OPENAI_ENDPOINT", "AZURE_OPENAI_API_KEY", "AZURE_OPENAI_DEPLOYMENT"])(
    "renvoie undefined sans %s",
    (champ) => {
      expect(configAzureDepuisEnv({ ...base, [champ]: "  " })).toBeUndefined();
    },
  );
});

describe("creerClientAzure", () => {
  it("appelle /chat/completions en Bearer avec un schéma JSON strict", async () => {
    const appeler = vi.fn(async () => reponse(JSON.stringify({ ok: true })));

    await expect(creerClientAzure(config, appeler).json(messages, format, Schema)).resolves.toEqual(
      {
        ok: true,
      },
    );

    const [url, init] = appeler.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://exemple.services.ai.azure.com/openai/v1/chat/completions");
    expect(init.headers).toMatchObject({ authorization: "Bearer cle-secrete" });
    const corps = JSON.parse(String(init.body));
    expect(corps).toEqual({
      model: "gpt-4.1-mini",
      messages,
      max_completion_tokens: 2000,
      response_format: {
        type: "json_schema",
        json_schema: { name: "test", strict: true, schema: { type: "object" } },
      },
    });
  });

  it.each([
    ["réseau", () => Promise.reject(new TypeError("fetch failed")), /injoignable/],
    ["statut HTTP", async () => new Response("{}", { status: 401 }), /répondu 401/],
    ["sans choices", async () => new Response("{}"), /sans contenu/],
    ["corps illisible", async () => new Response("<html>proxy</html>"), /illisible/],
    ["contenu vide", async () => reponse("  "), /sans contenu/],
    ["JSON invalide", async () => reponse("pas du json"), /JSON invalide/],
    ["format inattendu", async () => reponse(JSON.stringify({ ok: "oui" })), /format inattendu/],
  ])("lève ErreurAzure en cas d'erreur (%s)", async (_cas, impl, message) => {
    const client = creerClientAzure(config, vi.fn(impl));
    const appel = client.json(messages, format, Schema);
    await expect(appel).rejects.toThrow(ErreurAzure);
    await expect(client.json(messages, format, Schema)).rejects.toThrow(message);
  });
});
