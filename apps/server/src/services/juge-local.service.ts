import type { Juge, ReponseAJuger } from "../models/questionnaire.model";

/** Mots trop courants pour compter comme l'élément essentiel d'une réponse. */
const MOTS_VIDES = new Set([
  "les",
  "des",
  "une",
  "aux",
  "par",
  "pour",
  "dans",
  "sur",
  "avec",
  "son",
  "ses",
  "leur",
  "the",
  "and",
  "of",
]);

/** Minuscules, sans accents ni ponctuation : « L'Accord, 2015 » → « l accord 2015 ». */
export function normaliser(texte: string): string {
  return texte
    .normalize("NFD")
    .replaceAll(/\p{M}/gu, "")
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, " ")
    .trim();
}

const nombres = (texte: string): string[] => texte.match(/\d+/g) ?? [];
const motsSignificatifs = (texte: string): string[] =>
  texte.split(" ").filter((m) => m.length >= 3 && !/^\d+$/.test(m) && !MOTS_VIDES.has(m));

/** Une faute de frappe tolérée (substitution, ajout ou oubli d'une lettre). */
function presque(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let ecarts = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    if (++ecarts > 1) return false;
    if (a.length > b.length) i++;
    else if (b.length > a.length) j++;
    else {
      i++;
      j++;
    }
  }
  return ecarts + (a.length - i) + (b.length - j) <= 1;
}

/**
 * Juste si la réponse donne l'élément essentiel de la réponse attendue :
 * - une date ou un nombre attendu : chaque nombre cité figure dans la réponse attendue
 *   (« 2022 » pour « 30 novembre 2022 », mais pas « 2021 ») ;
 * - sinon : au moins un mot significatif en commun (« Burke » pour « Tarana Burke »),
 *   à une faute de frappe près.
 */
export function reponseJuste(attendue: string, texte: string): boolean {
  const a = normaliser(attendue);
  const t = normaliser(texte);
  if (!t) return false;
  if (a === t) return true;

  const nombresAttendus = nombres(a);
  if (nombresAttendus.length > 0) {
    const cites = nombres(t);
    return cites.length > 0 && cites.every((n) => nombresAttendus.includes(n));
  }

  const attendus = motsSignificatifs(a);
  return motsSignificatifs(t).some((m) => attendus.some((x) => presque(m, x)));
}

/**
 * Juge de repli, sans IA, quand Azure n'est pas configuré : le questionnaire de sortie reste
 * posé partout, avec une correction plus stricte (comparaison des mots et des nombres).
 */
export function creerJugeLocal(): Juge {
  return {
    juger: (reponses: ReponseAJuger[]) =>
      Promise.resolve(new Map(reponses.map((r) => [r.id, reponseJuste(r.attendue, r.texte)]))),
  };
}
