import { couleurCase, NB_CASES, normaliser, PAS, ROUE, type SalleRoue } from "@mas/core";

/**
 * Roue de roulette en « 3D » pour le terminal : vue en perspective, éclairée,
 * dessinée en demi-blocs (▀) pour doubler la résolution verticale.
 *
 * Fonction pure : un état (rotation du cylindre, bille) → des lignes de texte ANSI.
 * Même convention d'angles que le site 3D (voir @mas/core/roulette) :
 * φ = 0 vers le fond, φ = π/2 vers la droite ; la case k est à k·PAS − rotationRoue.
 */

/** Taille de l'image, en cellules : tient dans 80 colonnes et dans un terminal de 24 lignes. */
export const LARGEUR_ROUE = 78;
export const HAUTEUR_ROUE = 19;

/** Pixels : une cellule = deux pixels superposés (▀ couleur du haut, fond couleur du bas). */
const HAUTEUR_PX = HAUTEUR_ROUE * 2;
const CX = LARGEUR_ROUE / 2;
/** Demi-axes de l'ellipse du bol (pixels) : vue plongeante d'environ 26°. */
const RX = 34;
const RY = 15;
/** Centre de la roue : de la marge en haut pour les rebonds de la bille. */
const CY = 19;
/** Épaisseur du flanc du bol, visible à l'avant (pixels). */
const FLANC = 3;
/** Direction de la lumière (haut gauche). */
const LUMIERE = -0.8;

/** Rayons relatifs (1 = bord extérieur du bol). */
const R = {
  rebord: 0.92,
  piste: 0.76,
  anneauExterieur: 0.725,
  cases: 0.5,
  anneauInterieur: 0.47,
  cone: 0.12,
} as const;
/** La bille roule au milieu de la piste, puis se pose au milieu des cases. */
export const RAYON_PISTE = 0.84;
export const RAYON_CASES = 0.62;

/** Initiale affichée sur les cases proches (comme les numéros d'une vraie roue). */
const INITIALES: Record<SalleRoue, string> = {
  zero: "?",
  planete: "P",
  espace: "E",
  mobilite: "M",
  numerique: "N",
  societe: "S",
  loisirs: "L",
};

export interface PositionBille {
  /** Angle dans le repère de l'écran (radians). */
  angle: number;
  /** 0 = sur la piste, 1 = au fond d'une case. */
  descente: number;
  /** Hauteur du rebond, de 0 (posée) à 1. */
  rebond: number;
}

export interface VueRoue {
  rotationRoue: number;
  bille?: PositionBille;
  /** Positions récentes de la bille, de la plus récente à la plus ancienne (effet de vitesse). */
  trainee?: PositionBille[];
  /** Case à mettre en valeur (résultat). */
  gagnante?: number;
  /** Faux pour l'instant « éteint » du clignotement de la case gagnante. */
  eclat?: boolean;
}

/** Couleur d'un pixel : indice de la palette 256 couleurs, ou null (fond du terminal). */
type Pixel = number | null;

interface Incrustation {
  colonne: number;
  ligne: number;
  caractere: string;
  couleur: number;
  /** Pixel (ligne de pixels) sur lequel le caractère est posé : donne la couleur de fond. */
  py: number;
}

// ─── Couleurs ───────────────────────────────────────────────────────────────

/** Acajou du bol et du cylindre, du plus sombre au plus clair. */
const BOIS = [235, 237, 94, 130, 136] as const;
const CONE = [233, 235, 237, 94, 130, 137] as const;
const OR = [58, 94, 136, 178] as const;
const ARGENT = [242, 246, 250, 254] as const;
const COULEURS_CASES = {
  vert: [22, 28, 34],
  rouge: [52, 124, 160],
  noir: [16, 232, 234],
} as const;
const JAUNE = [178, 220, 226] as const;
const BLANC = 231;

/** Choisit une teinte dans une gamme selon une luminosité 0..1. */
function teinte(gamme: readonly number[], lumiere: number): number {
  const i = Math.round(Math.min(1, Math.max(0, lumiere)) * (gamme.length - 1));
  return gamme[i]!;
}

/** Luminosité perçue (0..1) d'une couleur de la palette 256 : sert au rendu sans couleurs. */
export function luminance(indice: number): number {
  let r: number;
  let v: number;
  let b: number;
  if (indice >= 232) {
    r = v = b = 8 + 10 * (indice - 232);
  } else if (indice >= 16) {
    const niveau = (n: number) => (n === 0 ? 0 : 55 + 40 * n);
    const i = indice - 16;
    r = niveau(Math.floor(i / 36));
    v = niveau(Math.floor(i / 6) % 6);
    b = niveau(i % 6);
  } else {
    r = v = b = indice === 0 ? 0 : 192;
  }
  return (0.2126 * r + 0.7152 * v + 0.0722 * b) / 255;
}

// ─── Scène ──────────────────────────────────────────────────────────────────

/** Case sous un angle de l'écran, et position dans la case (−0,5 … 0,5). */
function caseSousAngle(phi: number, rotationRoue: number): { k: number; fraction: number } {
  const position = normaliser(phi + rotationRoue) / PAS;
  const k = Math.round(position) % NB_CASES;
  return { k, fraction: position - Math.round(position) };
}

/** Position d'un point du plateau (rayon relatif, angle) en pixels. */
function projeter(rayon: number, phi: number): { x: number; y: number } {
  return { x: CX + rayon * RX * Math.sin(phi), y: CY - rayon * RY * Math.cos(phi) };
}

function couleurCaseRoue(vue: VueRoue, k: number, lumiere: number): number {
  if (vue.gagnante === k && vue.eclat !== false) return teinte(JAUNE, lumiere);
  return teinte(COULEURS_CASES[couleurCase(k)], lumiere);
}

/** Bras dorés du moyeu : distance (pixels) d'un point à l'axe projeté d'un bras. */
function surUnBras(dx: number, dy: number, rotationRoue: number): boolean {
  for (let j = 0; j < 4; j++) {
    const theta = (j * Math.PI) / 2 - rotationRoue;
    const ax = RX * Math.sin(theta);
    const ay = -RY * Math.cos(theta);
    const norme = Math.hypot(ax, ay);
    const le_long = (dx * ax + dy * ay) / norme;
    const ecart = Math.abs(dx * ay - dy * ax) / norme;
    if (le_long > 0 && ecart < 0.75) return true;
  }
  return false;
}

/** Couleur du plateau (bol, piste, cases, cône) au pixel (x, y). */
function pixelPlateau(vue: VueRoue, x: number, y: number): Pixel {
  const u = (x - CX) / RX;
  const v = -(y - CY) / RY;
  const r = Math.hypot(u, v);
  const phi = Math.atan2(u, v);
  const eclairage = 0.5 + 0.5 * Math.cos(phi - LUMIERE);

  if (r > 1) {
    // Flanc du bol, visible sous le bord avant.
    if (Math.abs(u) >= 1) return null;
    const bordAvant = CY + RY * Math.sqrt(1 - u * u);
    const profondeur = y - bordAvant;
    if (profondeur < 0 || profondeur >= FLANC) return null;
    if (profondeur < 1) return teinte(OR, 0.6 - 0.4 * u);
    return teinte(BOIS, 0.6 - 0.35 * u - 0.3 * (profondeur / FLANC));
  }
  if (r > R.rebord) return teinte(BOIS, 0.3 + 0.7 * eclairage);
  if (r > R.piste) {
    // Piste vernie : sombre, avec un reflet du côté de la lumière.
    if (r < R.piste + 0.02) return 235;
    const reflet = Math.cos(phi - LUMIERE);
    if (reflet > 0.97) return 248;
    if (reflet > 0.85) return 244;
    return 240;
  }
  if (r > R.anneauExterieur) return teinte(OR, 0.2 + 0.8 * eclairage);
  if (r > R.cases) {
    const { k } = caseSousAngle(phi, vue.rotationRoue);
    // Le fond de la case, côté cylindre, est dans l'ombre de la cloison.
    const fond = r < R.cases + 0.05 ? 0.1 : 0.45 + 0.55 * eclairage;
    return couleurCaseRoue(vue, k, fond);
  }
  if (r > R.anneauInterieur) return teinte(OR, 0.3 + 0.7 * eclairage);
  if (r > R.cone) {
    if (surUnBras(x - CX, y - CY, vue.rotationRoue) && r < 0.42) {
      return teinte(OR, 0.4 + 0.6 * eclairage);
    }
    // Cône du cylindre : plus clair du côté de la lumière et vers le sommet.
    return teinte(CONE, 0.1 + 0.6 * eclairage + 0.3 * (1 - r / R.anneauInterieur));
  }
  return teinte(ARGENT, 0.3 + 0.7 * eclairage);
}

/** Tourelle centrale : un petit mât argenté qui dépasse du plateau. */
function pixelTourelle(x: number, y: number): Pixel {
  const dx = x - CX;
  if (Math.abs(dx) > 1.6 || y > CY || y < CY - 5) return null;
  if (y < CY - 4) return Math.abs(dx) < 1 ? 255 : 250;
  return dx < 0 ? 252 : 246;
}

/** Calcule tous les pixels de l'image. */
function pixels(vue: VueRoue): Pixel[][] {
  const image: Pixel[][] = [];
  for (let py = 0; py < HAUTEUR_PX; py++) {
    const ligne: Pixel[] = [];
    for (let px = 0; px < LARGEUR_ROUE; px++) {
      const x = px + 0.5;
      const y = py + 0.5;
      ligne.push(pixelTourelle(x, y) ?? pixelPlateau(vue, x, y));
    }
    image.push(ligne);
  }
  return image;
}

/** Bille, traînée, ombre et initiales des cases proches, posées par-dessus les pixels. */
function incrustations(vue: VueRoue, image: Pixel[][]): Incrustation[] {
  const liste: Incrustation[] = [];
  const poser = (x: number, y: number, caractere: string, couleur: number) => {
    const colonne = Math.floor(x);
    const py = Math.floor(y);
    if (colonne < 0 || colonne >= LARGEUR_ROUE || py < 0 || py >= HAUTEUR_PX) return;
    liste.push({ colonne, ligne: Math.floor(py / 2), caractere, couleur, py });
  };

  // Initiales des cases tournées vers nous.
  for (let k = 0; k < NB_CASES; k++) {
    const phi = k * PAS - vue.rotationRoue;
    if (Math.cos(phi) > -0.35) continue;
    const { x, y } = projeter(RAYON_CASES + 0.02, phi);
    const gagnante = vue.gagnante === k && vue.eclat !== false;
    poser(x, y, INITIALES[ROUE[k]!], gagnante ? 16 : 252);
  }

  const position = (b: PositionBille) => {
    const rayon = RAYON_PISTE + (RAYON_CASES - RAYON_PISTE) * b.descente;
    return { ...projeter(rayon, b.angle), rayon };
  };

  // Traînée : la bille va trop vite pour l'œil.
  const teintesTrainee = [250, 245, 240];
  (vue.trainee ?? []).forEach((b, i) => {
    const { x, y } = position(b);
    poser(x, y - b.rebond * 6, i === 0 ? "•" : "·", teintesTrainee[i] ?? 238);
  });

  if (vue.bille) {
    const { x, y } = position(vue.bille);
    if (vue.bille.rebond > 0.08) {
      // Ombre au sol pendant les rebonds : c'est elle qui donne la hauteur.
      const sol = image[Math.floor(y)];
      if (sol && Math.floor(x) in sol) sol[Math.floor(x)] = 232;
    }
    poser(x, y - vue.bille.rebond * 6, "●", BLANC);
  }
  return liste;
}

// ─── Rendu texte ────────────────────────────────────────────────────────────

const ESC = String.fromCodePoint(27);
const DEGRADE_SANS_COULEUR = ".:-=+*#%@";

/** Une cellule du terminal : un caractère, sa couleur et celle du fond (null = par défaut). */
export interface Cellule {
  c: string;
  avant: Pixel;
  fond: Pixel;
}

const VIDE: Cellule = { c: " ", avant: null, fond: null };

/** Une cellule en couleurs : deux pixels (▀ dessus, fond dessous), ou un caractère incrusté. */
function celluleCouleur(
  haut: Pixel,
  bas: Pixel,
  incruste: Incrustation | undefined,
  image: Pixel[][],
): Cellule {
  if (incruste) {
    return {
      c: incruste.caractere,
      avant: incruste.couleur,
      fond: image[incruste.py]?.[incruste.colonne] ?? bas ?? haut,
    };
  }
  if (haut === null && bas === null) return VIDE;
  if (haut === bas) return { c: " ", avant: null, fond: haut };
  if (haut === null) return { c: "▄", avant: bas, fond: null };
  if (bas === null) return { c: "▀", avant: haut, fond: null };
  return { c: "▀", avant: haut, fond: bas };
}

/** Une cellule sans couleurs : la luminosité devient un caractère (.:-=+*#%@). */
function celluleSansCouleur(haut: Pixel, bas: Pixel, incruste: Incrustation | undefined): Cellule {
  if (incruste) return { c: incruste.caractere, avant: null, fond: null };
  const presents = [haut, bas].filter((p): p is number => p !== null);
  if (presents.length === 0) return VIDE;
  const l = presents.reduce((somme, p) => somme + luminance(p), 0) / presents.length;
  return { c: DEGRADE_SANS_COULEUR[Math.min(8, Math.floor(l * 9))]!, avant: null, fond: null };
}

export const memeCellule = (a: Cellule, b: Cellule) =>
  a.c === b.c && a.avant === b.avant && a.fond === b.fond;

/**
 * Texte d'une suite de cellules. Un code couleur n'est émis que lorsque la couleur change ;
 * `rogner` retire les espaces finaux sans fond (inutiles en fin de ligne).
 */
export function texteCellules(cellules: Cellule[], rogner = true): string {
  let fin = cellules.length;
  if (rogner) while (fin > 0 && memeCellule(cellules[fin - 1]!, VIDE)) fin--;
  let texte = "";
  let avant: Pixel | undefined;
  let fond: Pixel | undefined;
  let colore = false;
  for (const cel of cellules.slice(0, fin)) {
    if (cel.fond !== fond) {
      // Au début, rien à défaire : on ne remet le fond par défaut que s'il a changé.
      if (cel.fond !== null || fond !== undefined) {
        texte += cel.fond === null ? `${ESC}[49m` : `${ESC}[48;5;${cel.fond}m`;
        colore = true;
      }
      fond = cel.fond;
    }
    if (cel.c !== " " && cel.avant !== avant) {
      if (cel.avant !== null || avant !== undefined) {
        texte += cel.avant === null ? `${ESC}[39m` : `${ESC}[38;5;${cel.avant}m`;
        colore = true;
      }
      avant = cel.avant;
    }
    texte += cel.c;
  }
  return colore ? `${texte}${ESC}[0m` : texte;
}

/** La roue en cellules : HAUTEUR_ROUE lignes de LARGEUR_ROUE cellules exactement. */
export function cellulesRoue(vue: VueRoue, couleurs: boolean): Cellule[][] {
  const image = pixels(vue);
  const posees = incrustations(vue, image);
  const parCellule = new Map<string, Incrustation>();
  // Les dernières posées (bille) passent devant les premières (initiales).
  for (const inc of posees) parCellule.set(`${inc.ligne}:${inc.colonne}`, inc);

  const lignes: Cellule[][] = [];
  for (let ligne = 0; ligne < HAUTEUR_ROUE; ligne++) {
    const hauts = image[ligne * 2]!;
    const bas = image[ligne * 2 + 1]!;
    lignes.push(
      hauts.map((haut, colonne) => {
        const incruste = parCellule.get(`${ligne}:${colonne}`);
        return couleurs
          ? celluleCouleur(haut, bas[colonne]!, incruste, image)
          : celluleSansCouleur(haut, bas[colonne]!, incruste);
      }),
    );
  }
  return lignes;
}

/** Dessine la roue : HAUTEUR_ROUE lignes de LARGEUR_ROUE colonnes au plus. */
export function dessinerRoue(vue: VueRoue, couleurs: boolean): string[] {
  return cellulesRoue(vue, couleurs).map((ligne) => texteCellules(ligne));
}
