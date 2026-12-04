import type { Context } from "hono";
import { createMiddleware } from "hono/factory";
import type { RegleDebit } from "../models/limites.model";

/** Au-delà, on purge les compteurs expirés pour borner la mémoire. */
const CLES_MAX = 10_000;

interface Compteur {
  debut: number;
  compte: number;
}

export interface OptionsLimiteDebit extends RegleDebit {
  maintenant: () => number;
  /** Identifie le client (adresse IP par défaut). */
  cle?: (c: Context) => string;
  /** Nombre maximal de clients suivis en mémoire. */
  clesMax?: number;
  /** Réponse en cas de refus (JSON par défaut ; du texte pour curl). */
  refus?: (c: Context) => Response;
}

/**
 * Adresse du client. Derrière le routeur Heroku, la vraie adresse est la DERNIÈRE
 * de `X-Forwarded-For` (les précédentes sont fournies par le client, donc falsifiables).
 */
export function adresseClient(c: Context): string {
  const transmis = c.req.header("x-forwarded-for");
  const derniere = transmis?.split(",").at(-1)?.trim();
  return derniere || "inconnu";
}

/**
 * Limitation de débit en fenêtre fixe, en mémoire (une seule instance du serveur).
 * Au-delà de `max` requêtes sur `fenetreMs` : 429 avec `Retry-After`.
 */
export function creerLimiteDebit({
  max,
  fenetreMs,
  maintenant,
  cle = adresseClient,
  clesMax = CLES_MAX,
  refus = (c) => c.json({ erreur: "Trop de requêtes, réessayez plus tard" }, 429),
}: OptionsLimiteDebit) {
  const compteurs = new Map<string, Compteur>();

  const purger = (t: number) => {
    for (const [k, v] of compteurs) if (t - v.debut >= fenetreMs) compteurs.delete(k);
    // Toujours trop : on oublie les plus anciens (ordre d'insertion de la Map).
    for (const k of compteurs.keys()) {
      if (compteurs.size < clesMax) break;
      compteurs.delete(k);
    }
  };

  return createMiddleware(async (c, next) => {
    const t = maintenant();
    const k = cle(c);
    let compteur = compteurs.get(k);
    if (!compteur || t - compteur.debut >= fenetreMs) {
      if (!compteur && compteurs.size >= clesMax) purger(t);
      compteur = { debut: t, compte: 0 };
      compteurs.set(k, compteur);
    }
    compteur.compte++;

    const restant = Math.max(max - compteur.compte, 0);
    const reinitSecondes = Math.ceil((compteur.debut + fenetreMs - t) / 1000);
    c.header("RateLimit-Limit", String(max));
    c.header("RateLimit-Remaining", String(restant));
    c.header("RateLimit-Reset", String(reinitSecondes));

    if (compteur.compte > max) {
      c.header("Retry-After", String(reinitSecondes));
      return refus(c);
    }
    await next();
  });
}
