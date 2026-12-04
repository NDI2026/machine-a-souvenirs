import { describe, expect, it } from "vitest";
import { getOeuvre } from "@mas/content";
import { seqRng } from "@mas/core";
import { creerApp } from "../app";
import { TAILLE_MAX_MCP } from "./mcp.routes";

const BASE = "https://machine-a-souvenirs.example.org";
const ENTETES = {
  "content-type": "application/json",
  accept: "application/json, text/event-stream",
};

let id = 0;
const message = (method: string, params: Record<string, unknown> = {}) => ({
  jsonrpc: "2.0",
  id: ++id,
  method,
  params,
});

const envoyer = (app: ReturnType<typeof creerApp>, corps: unknown) =>
  app.request("/mcp", { method: "POST", headers: ENTETES, body: JSON.stringify(corps) });

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- réponse JSON-RPC lue telle quelle
type ReponseRpc = { result: any };
const lire = async (res: Response) => (await res.json()) as ReponseRpc;

describe("POST /mcp : le musée pour les assistants IA", () => {
  const app = creerApp({ urlPublique: BASE, rng: seqRng([0, 12, 0]) });

  it("se présente à un client MCP", async () => {
    const res = await envoyer(
      app,
      message("initialize", {
        protocolVersion: "2025-06-18",
        capabilities: {},
        clientInfo: { name: "test", version: "1.0.0" },
      }),
    );
    expect(res.status).toBe(200);
    const { result } = await lire(res);
    expect(result.serverInfo).toMatchObject({ name: "machine-a-souvenirs" });
    expect(result.capabilities.tools).toBeDefined();
    expect(result.instructions).toMatch(/souvenirs du futur/);
  });

  it("liste les trois tools", async () => {
    const { result } = await lire(await envoyer(app, message("tools/list")));
    expect(result.tools.map((t: { name: string }) => t.name).sort()).toEqual([
      "affronter_fortuna",
      "ma_vie_en_souvenirs",
      "verifier_un_souvenir",
    ]);
  });

  it("donne les liens du site public, comme la version curl", async () => {
    const res = await envoyer(
      app,
      message("tools/call", {
        name: "verifier_un_souvenir",
        arguments: { affirmation: "La première image d'un trou noir" },
      }),
    );
    const { result } = await lire(res);
    expect(result.structuredContent).toMatchObject({
      verdict: "reel",
      preuve: { lien: `${BASE}/salle/espace?oeuvre=trou-noir-2019` },
    });
  });

  it("garde l'état de Fortuna d'une requête à l'autre : un jeton ne sert qu'une fois", async () => {
    const appeler = async (args: Record<string, unknown>) =>
      (
        await lire(
          await envoyer(app, message("tools/call", { name: "affronter_fortuna", arguments: args })),
        )
      ).result;
    const q = (await appeler({ oeuvre: "dart-2022" })).structuredContent.question;
    const bonne = "abc"[getOeuvre("dart-2022")!.quiz[q.numero - 1]!.bonne]!;
    const juste = await appeler({ jeton: q.jeton, reponse: bonne });
    expect(juste.structuredContent.juste).toBe(true);
    const lien = new URL(juste.structuredContent.roulette.lien);
    expect(lien.origin).toBe(BASE);
    expect(lien.pathname).toMatch(/^\/salle\//);
    const rejoue = await appeler({ jeton: q.jeton, reponse: bonne });
    expect(rejoue.isError).toBe(true);
  });

  it("refuse un message trop long, un GET, et un JSON illisible", async () => {
    const long = await envoyer(app, { ...message("ping"), bourrage: "x".repeat(TAILLE_MAX_MCP) });
    expect(long.status).toBe(413);
    const get = await app.request("/mcp", { headers: { accept: "text/event-stream" } });
    expect(get.status).toBe(405);
    const illisible = await app.request("/mcp", { method: "POST", headers: ENTETES, body: "{" });
    expect(illisible.status).toBe(400);
  });

  it("sans PUBLIC_URL, les liens suivent l'adresse demandée", async () => {
    const locale = creerApp({ urlPublique: undefined });
    const res = await locale.request("http://localhost:3000/mcp", {
      method: "POST",
      headers: ENTETES,
      body: JSON.stringify(
        message("tools/call", { name: "ma_vie_en_souvenirs", arguments: { naissance: 2030 } }),
      ),
    });
    const { result } = await lire(res);
    expect(result.structuredContent.etapes[0].oeuvre.lien).toMatch(
      /^http:\/\/localhost:3000\/salle\//,
    );
  });
});
