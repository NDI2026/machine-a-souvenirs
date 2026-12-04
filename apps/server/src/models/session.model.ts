import type { EtatVisite } from "@mas/core/fortuna";

/** Nom du cookie qui porte l'identifiant de session. */
export const COOKIE_SESSION = "sid";

/** Durée de vie d'une session : 24 h. */
export const DUREE_SESSION_SECONDES = 60 * 60 * 24;

/**
 * Session anonyme : un identifiant et une date, aucune donnée sur le visiteur.
 * `visite` : suivi de la visite pour la question de retour de Fortuna (défi All in).
 */
export interface Session {
  id: string;
  creeeLe: number;
  visite?: EtatVisite;
}
