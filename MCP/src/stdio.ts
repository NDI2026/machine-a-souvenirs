/**
 * Le serveur MCP en local, sur l'entrée et la sortie standard (développement, clients sans HTTP) :
 *   npm run mcp:stdio            (liens vers PUBLIC_URL, sinon http://localhost:3000)
 */
import { randomBytes, randomInt } from "node:crypto";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { getOeuvre, getOeuvres, getSalle, getSalles } from "@mas/content";
import { creerCryptoRng } from "@mas/core";
import { creerMachineMcp } from "./index";

const machine = creerMachineMcp({
  musee: {
    listerSalles: getSalles,
    trouverSalle: getSalle,
    oeuvresDeSalle: getOeuvres,
    trouverOeuvre: getOeuvre,
  },
  rng: creerCryptoRng(randomInt),
  secret: randomBytes(32).toString("hex"),
});

await machine
  .serveur(process.env.PUBLIC_URL ?? "http://localhost:3000")
  .connect(new StdioServerTransport());
