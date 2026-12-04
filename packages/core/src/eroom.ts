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

/**
 * Poids lisible, identique sur tous les paliers : octets, puis Ko et Mo (1 Ko = 1 024 o,
 * comme le seuil de 20 Ko).
 */
export function formaterPoids(octets: number): string {
  if (octets < 1024) return `${Math.round(octets)} o`;
  const enKo = octets < 1024 * 1024;
  const valeur = enKo ? octets / 1024 : octets / (1024 * 1024);
  const nombre = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(valeur);
  return `${nombre} ${enKo ? "Ko" : "Mo"}`;
}

/**
 * Même formatage que `formaterPoids`, en source JavaScript littérale pour le script des pages
 * serveur T2–T8. Pas de `formaterPoids.toString()` : le code compilé peut appeler des aides du
 * transpileur (`__name` d'esbuild) absentes du navigateur. L'équivalence est testée.
 */
export const FORMATER_POIDS_JS =
  'o=>{if(o<1024)return Math.round(o)+" o";const k=o<1048576;return new Intl.NumberFormat("fr-FR",{maximumFractionDigits:1}).format(k?o/1024:o/1048576)+(k?" Ko":" Mo")}';
