/**
 * Compare le modèle configuré à Fortuna sans LLM sur le jeu d'évaluation (#36).
 * À lancer à la main, jamais en CI (chaque cas = un appel au modèle) :
 *
 *   npx tsx --env-file=.env scripts/evaluer-fortuna.ts
 *
 * Le modèle se choisit comme pour le serveur : FORTUNA_LLM_* (Qwen…) ou AZURE_OPENAI_*.
 * Le plus important dans le bilan : « faux juste » doit rester à 0.
 */
import { randomUUID } from "node:crypto";
import { creerCroupiereLocale, evaluerJeu, rapport } from "@mas/core/fortuna";
import { seqRng } from "@mas/core";
import {
  configLlmDepuisEnv,
  creerCroupiereLlm,
  decrireLlm,
} from "../apps/server/src/services/croupiere-llm.service";

console.log(
  rapport("Fortuna sans LLM (référence)", await evaluerJeu(creerCroupiereLocale(seqRng([0])))),
);

const config = configLlmDepuisEnv();
if (config) {
  const llm = creerCroupiereLlm(config, { genererNonce: () => randomUUID().replaceAll("-", "") });
  console.log("\n" + rapport(decrireLlm(config), await evaluerJeu(llm)));
} else {
  console.log("\nAucun modèle configuré (FORTUNA_LLM_* ou AZURE_OPENAI_* dans .env).");
}
