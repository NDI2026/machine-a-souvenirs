/** Logique pure (testée) utilisée par les pages. */

/** Forme d'un identifiant de salle : minuscules, chiffres et tirets (jamais « . » ni « / »). */
export const FORME_ID_SALLE = /^[a-z0-9-]+$/;

/** Extrait l'id de salle de /salle/<id> (ou null). */
export function salleIdDepuisChemin(chemin: string): string | null {
  const m = /^\/salle\/([a-z0-9-]+)\/?$/.exec(chemin);
  return m?.[1] ?? null;
}

export const urlSalle = (id: string): string => `/salle/${id}`;

/** Quitte la salle pour la rotonde (navigation réelle : une URL = une page). */
export function allerALaRotonde(): void {
  window.location.assign("/");
}

/** Index de l'œuvre active selon la progression du scroll (0 → 1). */
export function indexActif(progression: number, nbOeuvres: number): number {
  if (nbOeuvres <= 1) return 0;
  const p = Math.min(1, Math.max(0, progression));
  return Math.round(p * (nbOeuvres - 1));
}

export const LIBELLES_STATUT = {
  reel: "RÉEL",
  futur: "SOUVENIR DU FUTUR",
  corrompu: "ARCHIVE CORROMPUE · FICTION",
} as const;
