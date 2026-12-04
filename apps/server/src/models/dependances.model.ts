import type { Rng } from "@mas/core";
import type { Juge } from "../services/juge-ia.service";
import type { Limites } from "./limites.model";
import type { Session } from "./session.model";

/** Tout ce que l'application reçoit de l'extérieur : remplaçable dans les tests. */
export interface Dependances {
  rng: Rng;
  /** Stockage des sessions (en mémoire pour l'instant, SQLite plus tard). */
  sessions: Map<string, Session>;
  genererId: () => string;
  maintenant: () => number;
  /** URL publique du site, affichée dans les commandes de la version terminal. */
  urlPublique: string | undefined;
  /** Jeton des écritures du catalogue (ADMIN_TOKEN). Absent : catalogue en lecture seule. */
  jetonAdmin: string | undefined;
  /** Secret des jetons de Fortuna côté MCP (MCP_SECRET). Absent : tiré au hasard au démarrage. */
  secretMcp?: string;
  /** Attente entre deux images de la roulette animée (instantanée dans les tests). */
  dormir?: (ms: number) => Promise<void>;
  /** Vérifie les réponses du questionnaire de sortie (Azure). Absent : vérification indisponible. */
  juge: Juge | undefined;
  /** Garde-fous : débit, taille des corps, nombre de sessions. */
  limites: Limites;
}
