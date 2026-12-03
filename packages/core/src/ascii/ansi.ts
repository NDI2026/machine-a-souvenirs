/**
 * Couleurs ANSI pour la version terminal.
 * On reste en 256 couleurs : le truecolor n'est pas rendu par tous les terminaux,
 * ni forcément par la copie enregistrée que lit le jury.
 */

const ESC = String.fromCodePoint(27);
const RESET = `${ESC}[0m`;

export type Pinceau = (texte: string) => string;

export interface Palette {
  gras: Pinceau;
  attenue: Pinceau;
  accent: Pinceau;
  succes: Pinceau;
  alerte: Pinceau;
  /** Couleur libre au format #rrggbb (couleur d'une salle). */
  hex: (couleur: string) => Pinceau;
}

/** Convertit une composante 0-255 vers l'un des 6 niveaux du cube 256 couleurs. */
function niveauCube(composante: number): number {
  return Math.round((composante / 255) * 5);
}

/** Indice de la palette 256 couleurs le plus proche d'une couleur #rrggbb. */
export function hexVersAnsi256(couleur: string): number {
  const correspondance = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(couleur);
  if (!correspondance) throw new RangeError(`Couleur invalide : ${couleur}`);
  const [r, v, b] = correspondance.slice(1).map((hexa) => niveauCube(Number.parseInt(hexa, 16)));
  return 16 + 36 * r! + 6 * v! + b!;
}

function sgr(code: string): Pinceau {
  return (texte) => `${ESC}[${code}m${texte}${RESET}`;
}

const identite: Pinceau = (texte) => texte;

const PALETTE_COULEUR: Palette = {
  gras: sgr("1"),
  attenue: sgr("90"),
  accent: sgr("1;33"),
  succes: sgr("32"),
  alerte: sgr("31"),
  hex: (couleur) => sgr(`1;38;5;${hexVersAnsi256(couleur)}`),
};

const PALETTE_SANS_COULEUR: Palette = {
  gras: identite,
  attenue: identite,
  accent: identite,
  succes: identite,
  alerte: identite,
  hex: () => identite,
};

/** Palette active ou neutre (pour `?nocolor`). */
export function creerPalette(couleurs: boolean): Palette {
  return couleurs ? PALETTE_COULEUR : PALETTE_SANS_COULEUR;
}
