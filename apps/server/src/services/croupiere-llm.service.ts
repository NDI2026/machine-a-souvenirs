import {
  SortieIAInvalide,
  lireQuestionIA,
  lireVerdictIA,
  promptEvaluation,
  promptQuestion,
  type Croupiere,
  type Message,
} from "@mas/core/fortuna";

/**
 * Le modèle qui fait parler Fortuna, choisi **par configuration** (le fournisseur n'est pas encore
 * décidé par l'équipe) :
 * - `openai` : toute API compatible OpenAI (/chat/completions). Couvre Qwen en local
 *   (Ollama, vLLM) ou hébergé (DashScope), et la plupart des autres fournisseurs ;
 * - `azure` : un déploiement Azure OpenAI (AI Foundry).
 * La clé ne quitte jamais le serveur.
 */
export type ConfigLlm =
  | { fournisseur: "openai"; url: string; modele: string; cle?: string; delaiMs: number }
  | {
      fournisseur: "azure";
      endpoint: string;
      cle: string;
      deploiement: string;
      version: string;
      delaiMs: number;
    };

export interface OptionsLlm {
  fetch?: typeof fetch;
  /** Identifiant aléatoire des délimiteurs de la réponse du visiteur. */
  genererNonce: () => string;
}

const VERSION_AZURE_PAR_DEFAUT = "2024-10-21";
const DELAI_PAR_DEFAUT_MS = 8000;

function sansSlashFinal(url: string): string {
  let base = url;
  while (base.endsWith("/")) base = base.slice(0, -1);
  return base;
}

function delai(env: Record<string, string | undefined>): number {
  const ms = Number(env.FORTUNA_LLM_DELAI_MS);
  return Number.isInteger(ms) && ms > 0 ? ms : DELAI_PAR_DEFAUT_MS;
}

/**
 * Lit la configuration dans l'environnement ; `undefined` si aucun modèle n'est configuré
 * (Fortuna fonctionne alors sans LLM). `FORTUNA_LLM_*` est prioritaire sur `AZURE_OPENAI_*`.
 */
export function configLlmDepuisEnv(
  env: Record<string, string | undefined> = process.env,
): ConfigLlm | undefined {
  const lire = (cle: string) => env[cle]?.trim() || undefined;
  const delaiMs = delai(env);

  const url = lire("FORTUNA_LLM_URL");
  const modele = lire("FORTUNA_LLM_MODELE");
  if (url && modele) {
    const cle = lire("FORTUNA_LLM_CLE");
    return {
      fournisseur: "openai",
      url: sansSlashFinal(url),
      modele,
      delaiMs,
      ...(cle ? { cle } : {}),
    };
  }

  const endpoint = lire("AZURE_OPENAI_ENDPOINT");
  const cle = lire("AZURE_OPENAI_API_KEY");
  const deploiement = lire("AZURE_OPENAI_DEPLOYMENT");
  if (endpoint && cle && deploiement) {
    return {
      fournisseur: "azure",
      endpoint: sansSlashFinal(endpoint),
      cle,
      deploiement,
      version: lire("AZURE_OPENAI_API_VERSION") ?? VERSION_AZURE_PAR_DEFAUT,
      delaiMs,
    };
  }
  return undefined;
}

/** Nom lisible du modèle configuré (journaux, script d'évaluation). */
export function decrireLlm(config: ConfigLlm): string {
  return config.fournisseur === "openai"
    ? `${config.modele} via ${config.url}`
    : `Azure ${config.deploiement} via ${config.endpoint}`;
}

/** Erreur d'appel au modèle (réseau, délai, statut HTTP, réponse vide) : déclenche le repli. */
export class ErreurLlm extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ErreurLlm";
  }
}

interface Requete {
  url: string;
  enTetes: Record<string, string>;
  corps: Record<string, unknown>;
}

function preparer(config: ConfigLlm): Requete {
  if (config.fournisseur === "azure") {
    return {
      url:
        `${config.endpoint}/openai/deployments/${encodeURIComponent(config.deploiement)}` +
        `/chat/completions?api-version=${encodeURIComponent(config.version)}`,
      enTetes: { "api-key": config.cle },
      corps: {},
    };
  }
  return {
    url: `${config.url}/chat/completions`,
    enTetes: config.cle ? { authorization: `Bearer ${config.cle}` } : {},
    corps: { model: config.modele },
  };
}

export function creerCroupiereLlm(config: ConfigLlm, options: OptionsLlm): Croupiere {
  const appeler = options.fetch ?? fetch;
  const requete = preparer(config);

  async function completer(messages: Message[], temperature: number): Promise<string> {
    let res: Response;
    try {
      res = await appeler(requete.url, {
        method: "POST",
        headers: { "content-type": "application/json", ...requete.enTetes },
        body: JSON.stringify({
          ...requete.corps,
          messages,
          temperature,
          max_tokens: 600,
          response_format: { type: "json_object" },
        }),
        signal: AbortSignal.timeout(config.delaiMs),
      });
    } catch (erreur) {
      throw new ErreurLlm(`Modèle injoignable : ${(erreur as Error).name}`);
    }
    if (!res.ok) throw new ErreurLlm(`Le modèle a répondu ${res.status}`);
    const corps = (await res.json()) as { choices?: { message?: { content?: unknown } }[] };
    const contenu = corps.choices?.[0]?.message?.content;
    if (typeof contenu !== "string") throw new ErreurLlm("Réponse du modèle sans contenu");
    return contenu;
  }

  /** JSON invalide : une seule nouvelle tentative, puis l'erreur remonte (et le repli prend le relais). */
  async function avecUneRelance<T>(essai: () => Promise<T>): Promise<T> {
    try {
      return await essai();
    } catch (erreur) {
      if (!(erreur instanceof SortieIAInvalide)) throw erreur;
      return essai();
    }
  }

  return {
    genererQuestion: (salle) =>
      avecUneRelance(async () =>
        lireQuestionIA(await completer(promptQuestion(salle), 0.7), salle),
      ),
    evaluer: (q, salle, reponse) =>
      avecUneRelance(async () => {
        const messages = promptEvaluation(q, salle, reponse, options.genererNonce());
        return lireVerdictIA(await completer(messages, 0), q, salle, reponse);
      }),
  };
}
