import {
  etatBille,
  PAS,
  planifierLancer,
  TEMPS_PAR_DEFAUT,
  tirer,
  TOUR,
  type EtatBille,
  type PhaseBille,
  type PlanLancer,
  type Rng,
  type SalleRoue,
} from "@mas/core";
import type { PositionBille, VueRoue } from "./roue3d.service";

/**
 * Animation de la roulette dans le terminal (route /roulette/live).
 * Le serveur tire la case AVANT d'animer : la bille ne fait que suivre le plan de lancer
 * du site 3D (@mas/core), donc le terminal et le site montrent la même physique.
 */

export interface Lancer {
  index: number;
  salle: SalleRoue;
  plan: PlanLancer;
}

/** Écart maximal (radians) entre la case gagnante arrêtée et l'avant de la roue. */
const ECART_AVANT_MAX = 0.6;

/**
 * Tire la case, puis prépare un lancer réaliste vers elle.
 * Le cylindre part d'un angle choisi pour que la case gagnante s'arrête face au spectateur
 * (là où la perspective la montre en grand, avec son initiale), à un petit écart aléatoire près.
 * La case, elle, est tirée avant et ne dépend pas de ces choix.
 */
export function preparerLancer(rng: Rng): Lancer {
  const { index, salle } = tirer(rng);
  const alea = rng(1001) / 1000;
  // Même formule que planifierLancer : le cylindre parcourt vitesse × durée / 2 avant l'arrêt.
  const vitesseRoue = 1.6 + 0.6 * alea;
  const parcoursRoue = (vitesseRoue * TEMPS_PAR_DEFAUT.duree) / 2;
  const ecart = ((rng(1001) / 1000) * 2 - 1) * ECART_AVANT_MAX;
  // La case k est à k·PAS − rotation ; on la veut à π (devant) à la fin.
  const rotationDepart = index * PAS - Math.PI - ecart - parcoursRoue;
  const angleBille = (rng(3600) / 3600) * TOUR;
  return { index, salle, plan: planifierLancer(index, rotationDepart, angleBille, alea) };
}

/** La simulation (6,5 s) est jouée un peu plus vite : l'animation tient en ≈ 6 s, clignotement compris. */
export const ACCELERATION = 1.2;
export const IMAGES_PAR_SECONDE = 12;
/** Clignotements de la case gagnante, une fois la bille posée. */
const CLIGNOTEMENTS = 6;
const DUREE_CLIGNOTEMENT_MS = 110;
/** Écart (secondes de simulation) entre deux points de la traînée. */
const PAS_TRAINEE = 0.03;

export interface ImageAnimation {
  vue: VueRoue;
  phase: PhaseBille;
  /** Vitesse de la bille sur la roue, de 0 à 1 (pour la jauge). */
  vitesse: number;
  /** Attente après cette image, en millisecondes. */
  delaiMs: number;
}

const versPosition = (etat: EtatBille): PositionBille => ({
  angle: etat.angleBille,
  descente: etat.descente,
  rebond: etat.rebond,
});

/** Vitesse de la bille (rad/s de simulation) ramenée entre 0 et 1. */
function vitesseRelative(plan: PlanLancer, t: number): number {
  const dt = 0.02;
  const a = etatBille(plan, Math.max(0, t - dt)).angleBille;
  const b = etatBille(plan, t).angleBille;
  return Math.min(1, Math.abs(b - a) / dt / plan.vitesseBille);
}

/** Image finale : bille au repos, case gagnante allumée. */
export function vueFinale(lancer: Lancer): VueRoue {
  const etat = etatBille(lancer.plan, lancer.plan.temps.duree);
  return {
    rotationRoue: etat.rotationRoue,
    bille: versPosition(etat),
    gagnante: lancer.index,
    eclat: true,
  };
}

/** Toutes les images du lancer, de la main du croupier au clignotement final. */
export function imagesDuLancer(lancer: Lancer): ImageAnimation[] {
  const { plan } = lancer;
  const delaiMs = Math.round(1000 / IMAGES_PAR_SECONDE);
  const pasSimulation = ACCELERATION / IMAGES_PAR_SECONDE;
  const images: ImageAnimation[] = [];

  for (let t = 0; t < plan.temps.duree; t += pasSimulation) {
    const etat = etatBille(plan, t);
    const rapide = etat.phase === "lancer" || etat.phase === "piste" || etat.phase === "chute";
    const trainee = rapide
      ? [1, 2, 3].map((i) => versPosition(etatBille(plan, Math.max(0, t - i * PAS_TRAINEE))))
      : [];
    images.push({
      vue: {
        rotationRoue: etat.rotationRoue,
        bille: versPosition(etat),
        trainee,
        ...(etat.phase === "repos" ? { gagnante: lancer.index } : {}),
      },
      phase: etat.phase,
      vitesse: vitesseRelative(plan, t),
      delaiMs,
    });
  }

  const finale = vueFinale(lancer);
  for (let i = 0; i < CLIGNOTEMENTS; i++) {
    images.push({
      vue: { ...finale, eclat: i % 2 === 1 },
      phase: "repos",
      vitesse: 0,
      delaiMs: DUREE_CLIGNOTEMENT_MS,
    });
  }
  return images;
}

/** Durée totale de l'animation, en millisecondes (le défi demande moins de 8 s). */
export function dureeAnimationMs(images: ImageAnimation[]): number {
  return images.reduce((total, image) => total + image.delaiMs, 0);
}
