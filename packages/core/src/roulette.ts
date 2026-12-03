import type { Rng } from "./rng";

/**
 * Ordre des cases sur le plateau de la roulette (sens horaire vu du dessus).
 * Case 0 = salle secrète, comme le zéro vert d'une vraie roulette.
 */
export const CASES = [
  "zero",
  "planete",
  "espace",
  "mobilite",
  "numerique",
  "societe",
  "loisirs",
] as const;
export type CaseRoulette = (typeof CASES)[number];

export const NB_CASES = CASES.length;
const TOUR = Math.PI * 2;
/** Angle occupé par une case (radians). */
export const PAS = TOUR / NB_CASES;

export interface ResultatRoulette {
  index: number;
  salle: CaseRoulette;
}

/** Tire une case. Toutes les cases ont la même probabilité (1/7). */
export function tirer(rng: Rng): ResultatRoulette {
  const index = rng(NB_CASES);
  return { index, salle: CASES[index]! };
}

export function indexDeCase(salle: string): number {
  return CASES.indexOf(salle as CaseRoulette);
}

/** Ramène un angle dans [0, 2π[. */
export function normaliser(angle: number): number {
  return ((angle % TOUR) + TOUR) % TOUR;
}

/**
 * Rotation finale du plateau pour que la case `index` s'arrête sous le repère (direction +Z).
 *
 * Convention : la case k est dessinée à l'angle k·PAS (mesuré depuis +Z vers +X),
 * et le plateau tourne autour de Y. La case est sous le repère quand k·PAS + rotation ≡ 0 [2π].
 * Le résultat est toujours > `rotationActuelle` + (toursMin - 1) tours, pour que le plateau
 * tourne visiblement vers l'avant.
 */
export function rotationPlateauCible(
  rotationActuelle: number,
  index: number,
  toursMin = 3,
): number {
  verifierIndex(index);
  const base = Math.ceil(rotationActuelle / TOUR) * TOUR + toursMin * TOUR;
  return base - index * PAS;
}

/**
 * Angle final de la bille (elle tourne en sens inverse du plateau)
 * pour qu'elle s'arrête sur le repère (angle ≡ 0 [2π]).
 */
export function angleBilleCible(angleActuel: number, toursMin = 4): number {
  return Math.floor(angleActuel / TOUR) * TOUR - toursMin * TOUR;
}

/** Décélération douce (ease-out cubique), t dans [0, 1]. */
export function easeOutCubic(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return 1 - (1 - x) ** 3;
}

/** Interpolation entre deux angles selon la progression t (avec easing). */
export function interpolerRotation(depart: number, arrivee: number, t: number): number {
  return depart + (arrivee - depart) * easeOutCubic(t);
}

function verifierIndex(index: number): void {
  if (!Number.isInteger(index) || index < 0 || index >= NB_CASES) {
    throw new RangeError(`Index de case invalide : ${index}`);
  }
}
