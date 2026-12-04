/**
 * Largeur d'affichage d'un texte dans un terminal (en colonnes).
 *
 * Pourquoi pas `texte.length` : « é » compte 1 caractère mais un emoji en occupe 2 à l'écran,
 * un accent combinant 0, et les codes couleur ANSI ne s'affichent pas du tout.
 */

const ESC = String.fromCodePoint(27);
/** Séquences de couleur ANSI (SGR) : ESC [ … m */
const SEQUENCE_ANSI = new RegExp(`${ESC}\\[[0-9;]*m`, "g");

/** Aucune colonne : marques combinantes (accents, sélecteurs de variante) et caractères de format (ZWJ…). */
const LARGEUR_NULLE = /^[\p{M}\p{Cf}]$/u;
/** Deux colonnes : emoji et écritures chinoise, japonaise et coréenne. */
const LARGEUR_DOUBLE =
  /^[\p{Emoji_Presentation}\p{Script=Han}\p{Script=Hangul}\p{Script=Hiragana}\p{Script=Katakana}]$/u;

/** Retire les codes couleur ANSI. */
export function sansAnsi(texte: string): string {
  return texte.replace(SEQUENCE_ANSI, "");
}

/** Nombre de colonnes occupées par un caractère. */
export function largeurCaractere(caractere: string): 0 | 1 | 2 {
  if (LARGEUR_NULLE.test(caractere)) return 0;
  if (LARGEUR_DOUBLE.test(caractere)) return 2;
  return 1;
}

/** Nombre de colonnes occupées par le texte, codes ANSI ignorés. */
export function largeur(texte: string): number {
  let total = 0;
  for (const caractere of sansAnsi(texte)) total += largeurCaractere(caractere);
  return total;
}
