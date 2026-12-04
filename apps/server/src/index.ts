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

const serveur = serve({ fetch: app.fetch, port }, (info) => {
  console.log(`🎰 Machine à Souvenirs — serveur sur http://localhost:${info.port}`);
});

// Connexions lentes (slowloris) : une requête doit arriver en entier en moins de 15 s.
if ("requestTimeout" in serveur) {
  serveur.headersTimeout = 10_000;
  serveur.requestTimeout = 15_000;
}

// Arrêt propre : Heroku envoie SIGTERM puis tue le processus 30 s plus tard.
// On termine les requêtes en cours au lieu de les couper net.
const arreter = (signal: string) => {
  console.log(`${signal} reçu : arrêt du serveur…`);
  serveur.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 10_000).unref();
};
process.once("SIGTERM", () => arreter("SIGTERM"));
process.once("SIGINT", () => arreter("SIGINT"));
