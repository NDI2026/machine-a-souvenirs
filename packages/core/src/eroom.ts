export const PALIERS_EROOM = [
  "T0",
  "T1",
  "T2",
  "T3",
  "T4",
  "T5",
  "T6",
  "T7",
  "T8",
] as const;

export type PalierEroom = (typeof PALIERS_EROOM)[number];
export type PoidsParPalier = Readonly<Record<PalierEroom, number>>;

export const SEUIL_EROOM_OCTETS = 20 * 1024;
const RATIO_EROOM = 2 / 3;

export function budgetEroom(poidsPrecedent: number | null, seuil = SEUIL_EROOM_OCTETS): number {
  if (poidsPrecedent === null) return Number.POSITIVE_INFINITY;
  return Math.max(poidsPrecedent * RATIO_EROOM, seuil);
}

export function choisirPalierEroom(
  poidsPrecedent: number | null,
  poids: PoidsParPalier,
  seuil = SEUIL_EROOM_OCTETS,
  premierPalier: PalierEroom = "T0",
): PalierEroom {
  const budget = budgetEroom(poidsPrecedent, seuil);
  const index = PALIERS_EROOM.indexOf(premierPalier);
  return PALIERS_EROOM.slice(index).find((palier) => poids[palier] <= budget) ?? "T8";
}

export function poidsConformeEroom(
  poidsCourant: number,
  poidsPrecedent: number | null,
  seuil = SEUIL_EROOM_OCTETS,
): boolean {
  return poidsCourant <= seuil || poidsPrecedent === null || poidsCourant <= poidsPrecedent * RATIO_EROOM;
}
