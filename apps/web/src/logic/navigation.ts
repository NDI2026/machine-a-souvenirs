/** Logique pure (testée) utilisée par les pages. */

/** Extrait l'id de salle de /salle/<id> (ou null). */
export function salleIdDepuisChemin(chemin: string): string | null {
  const m = /^\/salle\/([a-z0-9-]+)\/?$/.exec(chemin);
  return m?.[1] ?? null;
}

export const urlSalle = (id: string): string => `/salle/${id}`;

/**
 * Index de l'œuvre désignée par `?oeuvre=<id>` (lien « Revoir l'œuvre » de Fortuna),
 * parmi les œuvres exposées sur les socles ; 0 si absente ou inconnue.
 */
export function oeuvreVisee(
  oeuvres: readonly { id: string }[],
  recherche: string,
  socles = oeuvres.length,
): number {
  const id = new URLSearchParams(recherche).get("oeuvre");
  const index = id ? oeuvres.findIndex((o) => o.id === id) : -1;
  return index > 0 && index < socles ? index : 0;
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
