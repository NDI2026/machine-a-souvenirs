import type { Rng } from "./rng";

/** Salles que la roulette peut désigner. `zero` = salle secrète (Archives corrompues). */
export const SALLES_ROUE = [
  "zero",
  "planete",
  "espace",
  "mobilite",
  "numerique",
  "societe",
  "loisirs",
] as const;
export type SalleRoue = (typeof SALLES_ROUE)[number];

/**
 * Les 37 cases de la roue, dans l'ordre du cylindre (sens horaire vu du dessus, case 0 = le zéro).
 * Pas de numéros : chaque case porte le logo d'une salle.
 * Répartition générée une fois pour toutes (dépôt machine-a-souvenirs-blender, scripts/, graine 2046) :
 *   · chaque salle a 6 cases, dont 3 rouges et 3 noires ;
 *   · deux logos identiques sont toujours séparés par au moins 3 cases ;
 *   · le zéro (vert) mène à la salle secrète.
 * ⚠️ Doit rester identique à la texture de la roue (machine-a-souvenirs-blender : textures/roue.json).
 */
export const ROUE: readonly SalleRoue[] = [
  "zero",
  "mobilite",
  "numerique",
  "loisirs",
  "planete",
  "societe",
  "espace",
  "numerique",
  "planete",
  "mobilite",
  "societe",
  "loisirs",
  "espace",
  "numerique",
  "planete",
  "societe",
  "mobilite",
  "espace",
  "loisirs",
  "planete",
  "numerique",
  "societe",
  "mobilite",
  "loisirs",
  "espace",
  "numerique",
  "mobilite",
  "planete",
  "societe",
  "espace",
  "loisirs",
  "mobilite",
  "numerique",
  "planete",
  "loisirs",
  "espace",
  "societe",
];

export const NB_CASES = ROUE.length;
export const TOUR = Math.PI * 2;
/** Angle occupé par une case (radians). */
export const PAS = TOUR / NB_CASES;

export type CouleurCase = "vert" | "rouge" | "noir";

/** Le zéro est vert, puis rouge et noir alternent (case 1 rouge), comme une vraie roulette. */
export function couleurCase(index: number): CouleurCase {
  verifierIndex(index);
  if (index === 0) return "vert";
  return index % 2 === 1 ? "rouge" : "noir";
}

/** Indices des cases qui mènent à une salle. */
export function casesDeSalle(salle: string): number[] {
  const indices: number[] = [];
  for (let i = 0; i < NB_CASES; i += 1) {
    if (ROUE[i] === salle) indices.push(i);
  }
  return indices;
}

/** Probabilité qu'une salle sorte (6/37 pour une salle publique, 1/37 pour le zéro). */
export function probabilite(salle: string): number {
  let cases = 0;
  for (const s of ROUE) {
    if (s === salle) cases += 1;
  }
  return cases / NB_CASES;
}

export interface ResultatRoulette {
  index: number;
  salle: SalleRoue;
}

/** Tire une case. Toutes les cases ont la même probabilité (1/37). */
export function tirer(rng: Rng): ResultatRoulette {
  const index = rng(NB_CASES);
  return { index, salle: ROUE[index]! };
}

/** Ramène un angle dans [0, 2π[. */
export function normaliser(angle: number): number {
  return ((angle % TOUR) + TOUR) % TOUR;
}

/** Ramène un angle dans ]-π, π]. */
export function ecartAngulaire(angle: number): number {
  const n = normaliser(angle);
  return n > Math.PI ? n - TOUR : n;
}

/** Décélération douce (ease-out cubique), t dans [0, 1]. */
export function easeOutCubic(t: number): number {
  const x = borner(t);
  return 1 - (1 - x) ** 3;
}

/** Transition douce (smoothstep), t dans [0, 1]. */
export function lisser(t: number): number {
  const x = borner(t);
  return x * x * (3 - 2 * x);
}

// ---------------------------------------------------------------------------
// Animation de la bille
// ---------------------------------------------------------------------------
//
// Conventions d'angle (identiques dans Blender et dans le site) :
//   · un angle φ désigne la direction (sin φ, -cos φ) dans le plan horizontal (x, z) de three.js :
//     φ = 0 vers le fond de la rotonde (-Z), φ = π/2 vers +X : sens horaire vu du dessus ;
//   · la case k est dessinée à l'angle k·PAS sur le cylindre ;
//   · le cylindre tourne de `rotationRoue` autour de Y : la case k se trouve alors à k·PAS − rotationRoue.
//
// La bille est donc dans la case k quand angleBille + rotationRoue ≡ k·PAS [2π].

/** Les cinq temps de l'animation (voir la maquette « La bille, en cinq temps »). */
export type PhaseBille = "lancer" | "piste" | "chute" | "rebonds" | "repos";

export interface PlanLancer {
  index: number;
  rotationRoueDepart: number;
  angleBilleDepart: number;
  /** Vitesse initiale du cylindre (rad/s), il ralentit jusqu'à l'arrêt complet à `duree`. */
  vitesseRoue: number;
  /** Vitesse initiale de la bille sur la piste (rad/s, sens opposé au cylindre). */
  vitesseBille: number;
  /** Vitesse de la bille quand elle décroche de la piste (rad/s). */
  vitesseDecroche: number;
  /** Décalage (en cases) entre la bille et sa case au moment des rebonds. */
  casesRebonds: number;
  /** Correction (rad) répartie sur la piste pour que la bille tombe dans la bonne case. */
  correction: number;
  temps: { lancer: number; piste: number; chute: number; rebonds: number; duree: number };
}

export interface EtatBille {
  phase: PhaseBille;
  rotationRoue: number;
  angleBille: number;
  /** 0 = sur la piste extérieure, 1 = au fond d'une case. */
  descente: number;
  /** Hauteur du rebond, de 0 (posée) à 1 (au plus haut). */
  rebond: number;
}

export const TEMPS_PAR_DEFAUT = {
  lancer: 0.4,
  piste: 3.8,
  chute: 4.6,
  rebonds: 5.6,
  duree: 6.5,
} as const;

/**
 * Prépare un lancer vers la case `index` (tirée par le serveur).
 * `alea` (0..1) varie légèrement les vitesses pour que deux lancers ne se ressemblent pas ;
 * il n'a aucune influence sur la case d'arrivée.
 */
export function planifierLancer(
  index: number,
  rotationRoueDepart: number,
  angleBilleDepart: number,
  alea = 0.5,
): PlanLancer {
  verifierIndex(index);
  const a = borner(alea);
  const plan: PlanLancer = {
    index,
    rotationRoueDepart,
    angleBilleDepart,
    vitesseRoue: 1.6 + 0.6 * a,
    vitesseBille: 15 + 4 * a,
    vitesseDecroche: 3.2,
    casesRebonds: 2 + Math.round(a * 2),
    correction: 0,
    temps: { ...TEMPS_PAR_DEFAUT },
  };
  // Sans correction, où serait la bille (par rapport au cylindre) au début des rebonds ?
  const t = plan.temps.chute;
  const relatif = angleBilleLibre(plan, t) + rotationRoue(plan, t);
  const voulu = index * PAS + plan.casesRebonds * PAS;
  plan.correction = ecartAngulaire(voulu - relatif);
  return plan;
}

/** Rotation du cylindre : décélération linéaire jusqu'à l'arrêt à la fin du lancer. */
export function rotationRoue(plan: PlanLancer, t: number): number {
  const T = plan.temps.duree;
  const x = Math.min(Math.max(t, 0), T);
  return plan.rotationRoueDepart + plan.vitesseRoue * (x - (x * x) / (2 * T));
}

/** Angle de la bille sans correction pendant la piste puis la chute. */
function angleBilleLibre(plan: PlanLancer, t: number): number {
  const { piste, chute } = plan.temps;
  const v0 = plan.vitesseBille;
  const v1 = plan.vitesseDecroche;
  const x = Math.min(Math.max(t, 0), piste);
  // vitesse qui décroît linéairement de v0 à v1 sur la piste
  let parcours = v0 * x - ((v0 - v1) * x * x) / (2 * piste);
  if (t > piste) {
    // pendant la chute, la bille ralentit encore jusqu'à suivre presque le cylindre
    const d = Math.min(t, chute) - piste;
    const duree = chute - piste;
    const v2 = v1 * 0.35;
    parcours += v1 * d - ((v1 - v2) * d * d) / (2 * duree);
  }
  return plan.angleBilleDepart - parcours;
}

/** État complet (cylindre + bille) au temps t (secondes depuis le lancer). */
export function etatBille(plan: PlanLancer, t: number): EtatBille {
  const { lancer, piste, chute, rebonds } = plan.temps;
  const roue = rotationRoue(plan, t);
  const cible = plan.index * PAS;

  if (t < chute) {
    const angle = angleBilleLibre(plan, t) + plan.correction * lisser(t / piste);
    const descente = t <= piste ? 0 : 0.85 * lisser((t - piste) / (chute - piste));
    const phase: PhaseBille = t < lancer ? "lancer" : t < piste ? "piste" : "chute";
    return { phase, rotationRoue: roue, angleBille: angle, descente, rebond: 0 };
  }

  if (t < rebonds) {
    // La bille saute de case en case en se rapprochant de la sienne.
    const u = (t - chute) / (rebonds - chute);
    const decalage = plan.casesRebonds * PAS * (1 - u) ** 2;
    const sauts = Math.abs(Math.sin(u * Math.PI * (plan.casesRebonds + 0.5))) * (1 - u) ** 1.5;
    return {
      phase: "rebonds",
      rotationRoue: roue,
      angleBille: cible + decalage - roue,
      descente: 0.85 + 0.15 * lisser(u),
      rebond: sauts,
    };
  }

  return {
    phase: "repos",
    rotationRoue: roue,
    angleBille: cible - roue,
    descente: 1,
    rebond: 0,
  };
}

/** Case dans laquelle se trouve la bille pour un état donné. */
export function caseSousBille(etat: Pick<EtatBille, "angleBille" | "rotationRoue">): number {
  return Math.round(normaliser(etat.angleBille + etat.rotationRoue) / PAS) % NB_CASES;
}

function borner(t: number): number {
  return Math.min(1, Math.max(0, t));
}

function verifierIndex(index: number): void {
  if (!Number.isInteger(index) || index < 0 || index >= NB_CASES) {
    throw new RangeError(`Index de case invalide : ${index}`);
  }
}
