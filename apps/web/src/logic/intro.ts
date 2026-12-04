import { CatmullRomCurve3, MathUtils, Vector3 } from "three";
import type { Pose } from "./salles";

/** Intro du site : vol d'arrivée de la caméra, accueil par Fortuna, puis elle s'efface. */
export type EtapeIntro = "arrivee" | "accueil" | "sortie";

/** Trajet de caméra : positions et points visés, parcourus ensemble en `duree` secondes. */
export interface Trajet {
  duree: number;
  positions: CatmullRomCurve3;
  cibles: CatmullRomCurve3;
}

/** Durée de la sortie : Fortuna s'efface pendant les 60 % premiers. */
export const DUREE_SORTIE = 3.2;
const FIN_FONDU = DUREE_SORTIE * 0.6;

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
const courbe = (points: Vector3[]) => new CatmullRomCurve3(points, false, "centripetal");

/** Cadrage de l'accueil : buste et visage de Fortuna au-dessus de la boîte de dialogue. */
export const CADRAGE = v(-0.25, 1.2, 5);

/** Du ciel étoilé de la coupole, la caméra plonge en tournant autour de la roue jusqu'à Fortuna. */
export const ARRIVEE: Trajet = {
  duree: 8,
  positions: courbe([
    v(2.2, 7.6, 2.6),
    v(6.4, 5.6, 1.2),
    v(7.2, 3.6, 6.2),
    v(3.2, 2.3, 9.4),
    v(-0.75, 1.62, 6.95),
  ]),
  cibles: courbe([v(0, 17, -3), v(0, 7, 0), v(0, 0.6, 0), v(0, 1.2, 3.5), CADRAGE.clone()]),
};

/** Accélère puis freine en douceur (dérivées première et seconde nulles aux extrémités). */
export const lisse = (u: number) => u * u * u * (u * (u * 6 - 15) + 10);

/** Sortie : la caméra recule en arc depuis le plan d'accueil jusqu'à l'entrée de la rotonde. */
export function trajetSortie(position: Vector3, regard: Vector3, entree: Pose): Trajet {
  return {
    duree: DUREE_SORTIE,
    positions: courbe([position.clone(), v(-2.6, 2.6, 9.6), v(...entree.position)]),
    cibles: courbe([regard.clone(), v(0, 1.5, 2.5), v(...entree.cible)]),
  };
}

/**
 * Place la caméra sur un trajet après `ecoule` secondes (aussitôt à la fin si les animations
 * sont réduites). Renvoie vrai quand le trajet est terminé.
 */
export function suivreTrajet(
  trajet: Trajet,
  ecoule: number,
  reduit: boolean,
  position: Vector3,
  regard: Vector3,
): boolean {
  const u = reduit ? 1 : MathUtils.clamp(ecoule / trajet.duree, 0, 1);
  const k = lisse(u);
  trajet.positions.getPoint(k, position);
  trajet.cibles.getPoint(k, regard);
  return u >= 1;
}

/**
 * Plan rapproché de l'accueil : il avance doucement vers Fortuna (35 cm en 16 s) et respire
 * (léger flottement, sauf animations réduites).
 */
export function planAccueil(
  ecoule: number,
  temps: number,
  reduit: boolean,
  position: Vector3,
  regard: Vector3,
) {
  const depart = ARRIVEE.positions.getPoint(1, position);
  const avance = MathUtils.clamp(ecoule / 16, 0, 1) * 0.35;
  depart.lerp(CADRAGE, avance / depart.distanceTo(CADRAGE));
  if (!reduit) {
    position.x += Math.sin(temps * 0.4) * 0.05;
    position.y += Math.sin(temps * 0.55) * 0.025;
  }
  regard.copy(CADRAGE);
}

/** Fortuna n'est présente que pendant l'intro ; à la sortie, elle s'efface en fondu. */
export function presenceFortuna(
  etape: EtapeIntro | null,
  ecoule: number,
): { visible: boolean; opacite: number } {
  if (!etape) return { visible: false, opacite: 0 };
  if (etape !== "sortie") return { visible: true, opacite: 1 };
  const opacite = 1 - MathUtils.smoothstep(ecoule, 0.9, FIN_FONDU);
  return { visible: ecoule <= FIN_FONDU, opacite };
}

/** Petit hochement de tête (radians) au début de chaque réplique. */
export function hochement(etape: EtapeIntro | null, depuisReplique: number, reduit: boolean) {
  if (etape !== "accueil" || reduit || depuisReplique < 0 || depuisReplique >= 0.7) return 0;
  return Math.sin((Math.PI * depuisReplique) / 0.7) * 0.07;
}

/** Salut du bras (0 → 1 → 0 en 1,6 s) quand Fortuna dit sa première réplique. */
export function salut(
  etape: EtapeIntro | null,
  ligne: number,
  depuisReplique: number,
  reduit: boolean,
) {
  if (etape !== "accueil" || ligne !== 0 || reduit) return 0;
  if (depuisReplique < 0 || depuisReplique >= 1.6) return 0;
  return Math.sin((Math.PI * depuisReplique) / 1.6);
}
