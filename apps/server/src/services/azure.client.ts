import type { z } from "zod";

/**
 * Client minimal d'Azure AI Foundry, API « v1 » compatible OpenAI :
 *   POST {AZURE_OPENAI_ENDPOINT}/chat/completions, clé dans `Authorization: Bearer`.
 * Exemple d'endpoint : https://<ressource>.services.ai.azure.com/openai/v1
 * Les réponses sont du JSON imposé par un schéma (structured outputs), puis revalidé avec zod.
 * La clé ne quitte jamais le serveur (ni le poste qui lance un script).
 */
export interface ConfigAzure {
  endpoint: string;
  cle: string;
  /** Nom du déploiement (ex. gpt-4.1-mini), passé comme `model`. */
  modele: string;
  delaiMs: number;
}

export const DELAI_AZURE_PAR_DEFAUT_MS = 10_000;

function sansSlashFinal(url: string): string {
  let fin = url.length;
  while (fin > 0 && url[fin - 1] === "/") fin--;
  return url.slice(0, fin);
}

/** Lit la configuration dans l'environnement ; `undefined` si un champ obligatoire manque. */
export function configAzureDepuisEnv(
  env: Record<string, string | undefined> = process.env,
): ConfigAzure | undefined {
  const lire = (cle: string) => env[cle]?.trim() || undefined;
  const endpoint = lire("AZURE_OPENAI_ENDPOINT");
  const cle = lire("AZURE_OPENAI_API_KEY");
  const modele = lire("AZURE_OPENAI_DEPLOYMENT");
  if (!endpoint || !cle || !modele) return undefined;
  const delai = Number(lire("AZURE_OPENAI_TIMEOUT_MS"));
  return {
    endpoint: sansSlashFinal(endpoint),
    cle,
    modele,
    delaiMs: Number.isInteger(delai) && delai > 0 ? delai : DELAI_AZURE_PAR_DEFAUT_MS,
  };
}

export interface Message {
  role: "system" | "user";
  content: string;
}

/** Schéma JSON imposé au modèle (mode strict : tous les champs requis, aucun champ en plus). */
export interface FormatJson {
  nom: string;
  schema: Record<string, unknown>;
}

/** Appel impossible, délai dépassé, statut HTTP en erreur ou sortie inexploitable. */
export class ErreurAzure extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ErreurAzure";
  }
}

export interface ClientAzure {
  /** Envoie la conversation et renvoie la sortie JSON du modèle, validée par `validation`. */
  json<T>(messages: Message[], format: FormatJson, validation: z.ZodType<T>): Promise<T>;
}

export function creerClientAzure(config: ConfigAzure, appeler: typeof fetch = fetch): ClientAzure {
  const url = `${config.endpoint}/chat/completions`;

  async function completer(messages: Message[], format: FormatJson): Promise<string> {
    let res: Response;
    try {
      res = await appeler(url, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${config.cle}` },
        // Ni `temperature` ni `max_tokens` : refusés par les modèles à raisonnement (gpt-5-mini).
        body: JSON.stringify({
          model: config.modele,
          messages,
          max_completion_tokens: 2000,
          response_format: {
            type: "json_schema",
            json_schema: { name: format.nom, strict: true, schema: format.schema },
          },
        }),
        signal: AbortSignal.timeout(config.delaiMs),
      });
    } catch (erreur) {
      throw new ErreurAzure(`Azure injoignable : ${(erreur as Error).name}`);
    }
    if (!res.ok) throw new ErreurAzure(`Azure a répondu ${res.status}`);
    let corps: { choices?: { message?: { content?: unknown } }[] };
    try {
      // Le délai couvre aussi la lecture du corps : un dépassement ici est une erreur d'Azure.
      corps = (await res.json()) as typeof corps;
    } catch {
      throw new ErreurAzure("Réponse d'Azure illisible");
    }
    const contenu = corps.choices?.[0]?.message?.content;
    if (typeof contenu !== "string" || !contenu.trim()) {
      throw new ErreurAzure("Réponse d'Azure sans contenu");
    }
    return contenu;
  }

  return {
    async json(messages, format, validation) {
      const brut = await completer(messages, format);
      let donnees: unknown;
      try {
        donnees = JSON.parse(brut);
      } catch {
        throw new ErreurAzure("Sortie d'Azure : JSON invalide");
      }
      const resultat = validation.safeParse(donnees);
      if (!resultat.success) throw new ErreurAzure("Sortie d'Azure : format inattendu");
      return resultat.data;
    },
  };
}
