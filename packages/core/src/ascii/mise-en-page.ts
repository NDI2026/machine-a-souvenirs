import { largeur, largeurCaractere } from "./largeur";

/** Largeur imposée par le défi « curl-moi ça ». */
export const COLONNES = 80;

/** Complète le texte avec des espaces jusqu'à `colonnes` (sans jamais couper). */
export function completer(texte: string, colonnes: number): string {
  return texte + " ".repeat(Math.max(0, colonnes - largeur(texte)));
}

/** Centre le texte sur `colonnes`. */
export function centrer(texte: string, colonnes: number): string {
  const marge = Math.max(0, Math.floor((colonnes - largeur(texte)) / 2));
  return completer(" ".repeat(marge) + texte, colonnes);
}

/** Coupe un texte brut (sans ANSI) à `colonnes`, en ajoutant « … » s'il dépasse. */
export function tronquer(texte: string, colonnes: number): string {
  if (largeur(texte) <= colonnes) return texte;
  let resultat = "";
  let occupe = 0;
  for (const caractere of texte) {
    const l = largeurCaractere(caractere);
    if (occupe + l > colonnes - 1) break;
    resultat += caractere;
    occupe += l;
  }
  return `${resultat}…`;
}

/** Découpe un mot plus long que la ligne en morceaux de `colonnes`. */
function decouperMot(mot: string, colonnes: number): string[] {
  const morceaux: string[] = [];
  let courant = "";
  for (const caractere of mot) {
    if (largeur(courant + caractere) > colonnes) {
      morceaux.push(courant);
      courant = "";
    }
    courant += caractere;
  }
  morceaux.push(courant);
  return morceaux;
}

/** Retour à la ligne automatique sur les espaces (texte brut, sans ANSI). */
export function envelopper(texte: string, colonnes: number): string[] {
  const mots = texte
    .split(/\s+/)
    .filter(Boolean)
    .flatMap((mot) => decouperMot(mot, colonnes));
  const lignes: string[] = [];
  let ligne = "";
  for (const mot of mots) {
    const candidate = ligne ? `${ligne} ${mot}` : mot;
    if (largeur(candidate) > colonnes) {
      lignes.push(ligne);
      ligne = mot;
    } else {
      ligne = candidate;
    }
  }
  if (ligne) lignes.push(ligne);
  return lignes;
}

/** Ligne horizontale. */
export function separateur(colonnes = COLONNES, motif = "─"): string {
  return motif.repeat(colonnes);
}

export interface OptionsCadre {
  colonnes?: number;
  /** Colore la bordure (ex. couleur de la salle). */
  bordure?: (texte: string) => string;
}

/** Encadre des lignes (déjà mises en forme) dans un cadre double ╔═╗. */
export function cadre(
  lignes: string[],
  { colonnes = COLONNES, bordure = (t) => t }: OptionsCadre = {},
): string[] {
  const interieur = colonnes - 4;
  const horizontal = "═".repeat(colonnes - 2);
  return [
    bordure(`╔${horizontal}╗`),
    ...lignes.map((ligne) => `${bordure("║")} ${completer(ligne, interieur)} ${bordure("║")}`),
    bordure(`╚${horizontal}╝`),
  ];
}

/** Jauge horizontale : ██████░░░░ */
export function jauge(valeur: number, maximum: number, segments = 10): string {
  const pleins = Math.round((Math.min(Math.max(valeur, 0), maximum) / maximum) * segments);
  return "█".repeat(pleins) + "░".repeat(segments - pleins);
}

/** Place des blocs de lignes côte à côte, à des colonnes données. */
export function juxtaposer(blocs: Array<{ colonne: number; lignes: string[] }>): string[] {
  const hauteur = Math.max(...blocs.map((b) => b.lignes.length));
  return Array.from({ length: hauteur }, (_, i) => {
    let ligne = "";
    for (const { colonne, lignes } of blocs) ligne = completer(ligne, colonne) + (lignes[i] ?? "");
    return ligne.trimEnd();
  });
}
