/** Logique pure (testée) utilisée par les pages. */

/** Extrait l'id de salle de /salle/<id> (ou null). */
export function salleIdDepuisChemin(chemin: string): string | null {
  const m = /^\/salle\/([a-z0-9-]+)\/?$/.exec(chemin);
  return m?.[1] ?? null;
}

export const urlSalle = (id: string): string => `/salle/${id}`;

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

/**
 * Assainit le pseudo saisi (même règle que le serveur) : renvoie une copie
 * débarrassée de tout caractère hors liste blanche, ou null si le pseudo
 * n'était pas conforme. C'est cette copie, et non la saisie brute, qui doit
 * être stockée.
 */
export function pseudoAssaini(pseudo: string): string | null {
  const p = pseudo.trim();
  const propre = p.replace(/[^\p{L}\p{N} _-]/gu, "");
  return propre.length > 0 && propre.length <= 24 && propre === p ? propre : null;
}

/** Vrai si le pseudo respecte la règle partagée avec le serveur. */
export function pseudoValide(pseudo: string): boolean {
  return pseudoAssaini(pseudo) !== null;
}
