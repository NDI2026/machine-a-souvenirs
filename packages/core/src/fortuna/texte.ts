/**
 * Nettoyage de texte non fiable (réponse du visiteur, sortie de l'IA), sans expression régulière
 * sur des caractères de contrôle : on parcourt les points de code un par un.
 *
 * Retire : séquences d'échappement de terminal (ANSI CSI, OSC…), caractères de contrôle C0/C1
 * (sauf saut de ligne), caractères invisibles ou de contrôle bidirectionnel, et demi-paires
 * UTF-16 isolées (texte qui ne serait pas de l'UTF-8 valide).
 */

const ESC = 0x1b;
const BEL = 0x07;
const ST_C1 = 0x9c;
const CSI_C1 = 0x9b;

/** Caractères invisibles ou bidirectionnels utilisés pour masquer du texte. */
function invisible(cp: number): boolean {
  return (
    (cp >= 0x200b && cp <= 0x200f) || // espaces de largeur nulle, marques LRM/RLM
    (cp >= 0x202a && cp <= 0x202e) || // incorporations et forçages bidirectionnels
    (cp >= 0x2060 && cp <= 0x2064) || // joiner de mots, opérateurs invisibles
    (cp >= 0x2066 && cp <= 0x2069) || // isolats bidirectionnels
    cp === 0xfeff || // BOM
    cp === 0x00ad // trait d'union conditionnel
  );
}

function controle(cp: number): boolean {
  return cp < 0x20 || (cp >= 0x7f && cp <= 0x9f);
}

function demiPaire(cp: number): boolean {
  return cp >= 0xd800 && cp <= 0xdfff;
}

/** Fin d'une séquence CSI (ESC [ … lettre finale) : octet final dans 0x40..0x7e. */
function finCsi(cp: number): boolean {
  return cp >= 0x40 && cp <= 0x7e;
}

/** Saute les paramètres d'une séquence CSI qui commencent à `j`. Renvoie l'index suivant. */
function sauterCsi(cps: readonly number[], j: number): number {
  let k = j;
  while (k < cps.length && !finCsi(cps[k]!)) k++;
  return k + 1;
}

/** Saute une chaîne OSC, DCS, APC ou PM qui commence à `j` (jusqu'à BEL ou ST). */
function sauterChaine(cps: readonly number[], j: number): number {
  let k = j;
  while (k < cps.length) {
    const c = cps[k]!;
    if (c === BEL || c === ST_C1) return k + 1;
    if (c === ESC && cps[k + 1] === 0x5c) return k + 2;
    k++;
  }
  return k;
}

/** Saute une séquence d'échappement qui commence à `i` (sur ESC). Renvoie l'index suivant. */
function sauterEchappement(cps: readonly number[], i: number): number {
  const suivant = cps[i + 1];
  if (suivant === 0x5b) return sauterCsi(cps, i + 2); // ESC [
  if (suivant === 0x5d || suivant === 0x50 || suivant === 0x5f || suivant === 0x5e) {
    return sauterChaine(cps, i + 2); // ESC ] (OSC), ESC P (DCS), ESC _ (APC), ESC ^ (PM)
  }
  return i + 2; // séquence à deux caractères (ESC c, ESC 7…) ou ESC final
}

/**
 * Retire tout ce qui n'est pas du texte affichable. Les tabulations deviennent des espaces,
 * les retours chariot disparaissent, les sauts de ligne sont gardés.
 */
export function retirerInvisibles(texte: string): string {
  const cps: number[] = [];
  for (let i = 0; i < texte.length; i++) {
    const unite = texte.codePointAt(i)!;
    cps.push(unite);
    if (unite > 0xffff) i++;
  }
  let sortie = "";
  let i = 0;
  while (i < cps.length) {
    const cp = cps[i]!;
    if (cp === ESC) {
      i = sauterEchappement(cps, i);
      continue;
    }
    if (cp === CSI_C1) {
      i = sauterCsi(cps, i + 1);
      continue;
    }
    i++;
    if (cp === 0x0a) sortie += "\n";
    else if (cp === 0x09) sortie += " ";
    else if (!controle(cp) && !invisible(cp) && !demiPaire(cp)) sortie += String.fromCodePoint(cp);
  }
  return sortie;
}

/** Réduit les espaces multiples, limite à une ligne vide consécutive, retire les bords. */
export function compacterEspaces(texte: string): string {
  const lignes = texte.split("\n").map((ligne) => ligne.split(" ").filter(Boolean).join(" "));
  const gardees = lignes.filter((ligne, i) => ligne !== "" || lignes[i - 1] !== "");
  return gardees.join("\n").trim();
}

/** Nombre de caractères tels que le visiteur les voit (points de code, pas unités UTF-16). */
export function longueur(texte: string): number {
  return [...texte].length;
}

/** Tronque à `max` caractères (points de code) en ajoutant « … » si besoin. */
export function tronquer(texte: string, max: number): string {
  const cps = [...texte];
  if (cps.length <= max) return texte;
  return (
    cps
      .slice(0, Math.max(0, max - 1))
      .join("")
      .trimEnd() + "…"
  );
}

/** Nettoyage complet d'un texte venu de l'IA, avant affichage (web, terminal, MCP). */
export function nettoyerTexteIA(texte: string, max: number): string {
  return tronquer(compacterEspaces(retirerInvisibles(texte.normalize("NFC"))), max);
}
