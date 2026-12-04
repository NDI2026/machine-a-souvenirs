/**
 * Repères des maquettes Blender (machine-a-souvenirs-blender : Musée3D_v2.blend), traduits pour le site.
 * Blender (x, y, z) avec Z en haut  →  three.js (x, z, -y) avec Y en haut.
 * Logique pure, testée dans salles.test.ts.
 */

/** Chiffre romain de chaque salle (la salle secrète est le zéro). */
export const ROMAINS: Record<string, string> = {
  planete: "I",
  espace: "II",
  mobilite: "III",
  numerique: "IV",
  societe: "V",
  loisirs: "VI",
  zero: "0",
};

/** Ordre des logos dans la texture machine-a-souvenirs-blender : textures/pictos_atlas.png (7 cases de 256 px). */
export const ATLAS_ORDRE = [
  "planete",
  "espace",
  "mobilite",
  "numerique",
  "societe",
  "loisirs",
  "zero",
] as const;

export function indexAtlas(salle: string): number {
  return Math.max(0, ATLAS_ORDRE.indexOf(salle as (typeof ATLAS_ORDRE)[number]));
}

/** Angle de chaque porte de la rotonde (degrés depuis +X Blender, sens trigonométrique). */
export const ANGLES_PORTES: Record<string, number> = {
  mobilite: 0,
  espace: 45,
  zero: 90,
  planete: 135,
  loisirs: 180,
  societe: 225,
  numerique: 315,
};

export type Vec3 = [number, number, number];

/** Point au pied d'une porte, dans le repère three.js, à `rayon` mètres du centre. */
export function pointPorte(salle: string, rayon = 10, hauteur = 0): Vec3 {
  const a = ((ANGLES_PORTES[salle] ?? 0) * Math.PI) / 180;
  return [arrondi(rayon * Math.cos(a)), hauteur, arrondi(-rayon * Math.sin(a))];
}

export interface Pose {
  position: Vec3;
  cible: Vec3;
}

/** Pose de caméra qui regarde la porte désignée depuis l'autre côté de la roue. */
export function poseVersPorte(salle: string): Pose {
  const petite = salle === "zero";
  const [x, , z] = pointPorte(salle, 1);
  return {
    position: [arrondi(-x * 5.5), 2.3, arrondi(-z * 5.5)],
    cible: [arrondi(x * 10), petite ? 1.5 : 2.9, arrondi(z * 10)],
  };
}

/** Pose de caméra pour admirer l'œuvre posée sur un socle situé en (x, z). */
export function poseSocle(x: number, z: number): Pose {
  const cote = x < 0 ? -1 : 1;
  return {
    position: [arrondi(-cote * 0.7), 1.7, arrondi(z + 2.7)],
    cible: [x, 1.35, z],
  };
}

/** Interpolation linéaire entre deux poses. */
export function melangerPoses(a: Pose, b: Pose, t: number): Pose {
  const u = Math.min(1, Math.max(0, t));
  const mix = (p: Vec3, q: Vec3): Vec3 => [
    p[0] + (q[0] - p[0]) * u,
    p[1] + (q[1] - p[1]) * u,
    p[2] + (q[2] - p[2]) * u,
  ];
  return { position: mix(a.position, b.position), cible: mix(a.cible, b.cible) };
}

/** Pose sur le rail des socles pour une progression de scroll (0 → 1). */
export function poseSurRail(poses: Pose[], progression: number): Pose {
  if (poses.length === 0) throw new RangeError("Aucune pose");
  if (poses.length === 1) return poses[0]!;
  const p = Math.min(1, Math.max(0, progression)) * (poses.length - 1);
  const i = Math.min(Math.floor(p), poses.length - 2);
  const u = p - i;
  // on s'attarde devant chaque socle : plateau autour des positions entières
  const lisse = u * u * (3 - 2 * u);
  return melangerPoses(poses[i]!, poses[i + 1]!, lisse);
}

/** Socles présents dans la maquette Blender (deux rangées de 4). */
export const SOCLES_MAQUETTE = 8;
/** Emplacements utilisés par salle : jusqu'à 8 événements, 4 de chaque côté. */
export const SOCLES_MAX = SOCLES_MAQUETTE;
export const soclesUtilises = (nbOeuvres: number) => Math.min(Math.max(nbOeuvres, 0), SOCLES_MAX);

/**
 * Salle zéro : les archives sont accrochées dans les niches (3 à gauche, 3 à droite),
 * dans l'ordre de visite (gauche, droite, gauche…). Repère three.js : côté −1 = mur gauche.
 */
export const TABLEAUX: ReadonlyArray<{ cote: -1 | 1; z: number }> = [
  { cote: -1, z: -16 },
  { cote: 1, z: -16 },
  { cote: -1, z: -20 },
  { cote: 1, z: -20 },
  { cote: -1, z: -24 },
  { cote: 1, z: -24 },
];
/** Plan des tableaux : juste devant le fond des niches (x = ±5,99 dans la maquette). */
export const X_TABLEAU = 5.9;
export const Y_TABLEAU = 2.25;

/** Pose de caméra face à un tableau accroché au mur (légèrement de biais, à hauteur d'yeux). */
export function poseTableau(cote: -1 | 1, z: number): Pose {
  return {
    position: [arrondi(cote * 1.4), 1.75, arrondi(z + 1.3)],
    cible: [arrondi(cote * X_TABLEAU), Y_TABLEAU - 0.05, z],
  };
}

function arrondi(v: number): number {
  return Math.round(v * 1000) / 1000 || 0;
}
