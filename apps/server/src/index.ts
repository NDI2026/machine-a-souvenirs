import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { relative } from "node:path";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { creerApp } from "./app";

const port = Number(process.env.PORT ?? 3000);
const app = creerApp();

if (process.env.NODE_ENV === "production") {
  // Build du front (npm run build) servi par le même serveur.
  const dist = fileURLToPath(new URL("../../web/dist/", import.meta.url));
  const racine = relative(process.cwd(), dist) || ".";
  const pageSalle = await readFile(`${dist}salle.html`, "utf8");

  app.get("/salle/:id", (c) => c.html(pageSalle));
  app.use("/*", serveStatic({ root: racine }));
}

serve({ fetch: app.fetch, port }, (info) => {
  console.log(`🎰 Machine à Souvenirs — serveur sur http://localhost:${info.port}`);
});
