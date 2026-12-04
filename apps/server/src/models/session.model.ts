import type { PalierEroom } from "@mas/core";

/** Nom du cookie qui porte l'identifiant de session. */
export const COOKIE_SESSION = "sid";

/** Durée de vie d'une session : 24 h. */
export const DUREE_SESSION_SECONDES = 60 * 60 * 24;

/** Mesures EROOM cumulées dans la session, sans donnée personnelle. */
export interface EtatEroom {
  dernierPoids: number | null;
  dernierPalier: PalierEroom | null;
  poidsTotal: number;
  pages: number;
}

/**
 * Page EROOM servie et pas encore mesurée : son numéro (repris par la page dans sa mesure)
 * et le poids compressé des ressources qu'elle nécessite, connu du serveur au moment du rendu.
 */
export interface PageEroomOuverte {
  numero: number;
  poidsNecessaire: number;
}

/** Session anonyme : un identifiant, une date et des mesures techniques de navigation. */
export interface Session {
  id: string;
  creeeLe: number;
  eroom: EtatEroom;
  /** Nombre de pages EROOM servies : le numéro de la prochaine page est `pagesServies + 1`. */
  pagesServies?: number;
  pageOuverte?: PageEroomOuverte | null;
}
