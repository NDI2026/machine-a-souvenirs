// Prépare avec Azure les questions ouvertes du questionnaire de sortie de salle :
//   npm run questions:generer                       toutes les œuvres sans questions
//   npm run questions:generer -- --salle Espace     une seule salle
//   npm run questions:generer -- --essai            affiche sans rien écrire
// Lit AZURE_OPENAI_ENDPOINT, AZURE_OPENAI_API_KEY et AZURE_OPENAI_DEPLOYMENT dans .env.
// Écrit dans packages/content/data/salle.json : RELISEZ le diff (git diff) avant de commiter.
// Les œuvres qui ont déjà des questions ne sont jamais modifiées : on peut relancer sans risque.
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { format, resolveConfig } from "prettier";
import {
  genererQuestions,
  oeuvresATraiter,
  type SalleBrute,
} from "../apps/server/src/outils/generation-questions";
import {
  configAzureDepuisEnv,
  creerClientAzure,
  ErreurAzure,
} from "../apps/server/src/services/azure.client";

const FICHIER = fileURLToPath(new URL("../packages/content/data/salle.json", import.meta.url));

const { values } = parseArgs({
  options: { salle: { type: "string" }, essai: { type: "boolean", default: false } },
});

const config = configAzureDepuisEnv();
if (!config) {
  console.error(
    "Azure n'est pas configuré : renseignez AZURE_OPENAI_ENDPOINT, AZURE_OPENAI_API_KEY et " +
      "AZURE_OPENAI_DEPLOYMENT dans .env (voir .env.example).",
  );
  process.exit(1);
}
const client = creerClientAzure({ ...config, delaiMs: Math.max(config.delaiMs, 30_000) });

const fichier = JSON.parse(await readFile(FICHIER, "utf8")) as SalleBrute[];
const aTraiter = oeuvresATraiter(fichier, values.salle);
console.log(`${aTraiter.length} œuvre(s) sans questions, modèle ${config.modele}.`);

async function enregistrer() {
  const options = (await resolveConfig(FICHIER)) ?? {};
  const texte = await format(JSON.stringify(fichier, null, 2), { ...options, parser: "json" });
  await writeFile(FICHIER, texte);
}

let ecrites = 0;
let echecs = 0;
for (const oeuvre of aTraiter) {
  try {
    const questions = await genererQuestions(client, oeuvre);
    console.log(`\n✔ ${oeuvre.nom}`);
    for (const { q, reponse } of questions) console.log(`   - ${q}\n     → ${reponse}`);
    if (values.essai) continue;
    oeuvre.questions = questions;
    await enregistrer(); // après chaque œuvre : rien n'est perdu si le script s'arrête
    ecrites++;
  } catch (erreur) {
    if (!(erreur instanceof ErreurAzure)) throw erreur;
    echecs++;
    console.error(`\n✘ ${oeuvre.nom} : ${erreur.message}`);
  }
}

console.log(
  values.essai
    ? "\nMode essai : rien n'a été écrit."
    : `\n${ecrites} œuvre(s) complétée(s), ${echecs} échec(s). Relisez : git diff ${FICHIER}`,
);
if (echecs > 0) process.exitCode = 1;
