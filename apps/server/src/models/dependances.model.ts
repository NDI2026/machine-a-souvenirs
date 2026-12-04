import type { Rng } from "@mas/core";
import type { Croupiere } from "@mas/core/fortuna";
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
  /** Garde-fous : débit, taille des corps, nombre de sessions. */
  limites: Limites;
  /**
   * Fortuna, la croupière IA (défi All in). Par défaut : Azure si configuré, avec repli
   * sans LLM ; sinon directement le repli sans LLM.
   */
  croupiere: Croupiere;
}
