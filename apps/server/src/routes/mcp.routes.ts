import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import type { MachineMcp } from "@mas/mcp";

/** Un message JSON-RPC d'un assistant tient largement dans 64 Kio. */
export const TAILLE_MAX_MCP = 64 * 1024;

/** Erreur JSON-RPC sans identifiant : la requête n'a pas pu être lue. */
const erreurJsonRpc = (message: string) => ({
  jsonrpc: "2.0" as const,
  error: { code: -32_000, message },
  id: null,
});

/**
 * POST /mcp : le serveur MCP du musée en HTTP « streamable », sans session.
 * Chaque requête a son propre McpServer ; l'état utile (jetons de Fortuna déjà joués,
 * débit de la roulette) est partagé par `machine`.
 */
export function creerRoutesMcp(machine: MachineMcp, options: { urlPublique: string | undefined }) {
  const routes = new Hono();

  routes.post(
    "/mcp",
    bodyLimit({
      maxSize: TAILLE_MAX_MCP,
      onError: (c) => c.json(erreurJsonRpc("Message trop long"), 413),
    }),
    async (c) => {
      const base = options.urlPublique?.trim() ? options.urlPublique : new URL(c.req.url).origin;
      const serveur = machine.serveur(base);
      const transport = new WebStandardStreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
        enableJsonResponse: true,
      });
      await serveur.connect(transport);
      try {
        return await transport.handleRequest(c.req.raw);
      } finally {
        await serveur.close();
      }
    },
  );

  // Sans session, pas de flux d'événements (GET) ni de fin de session (DELETE).
  routes.on(["GET", "DELETE"], "/mcp", (c) =>
    c.json(erreurJsonRpc("Méthode non prise en charge : envoyez vos messages en POST."), 405, {
      Allow: "POST",
    }),
  );

  return routes;
}
