import type { Oeuvre } from "@mas/content";
import { cadre, centrer, envelopper, jauge, tronquer } from "@mas/core/ascii";
import { SOCLES_MAX } from "./salles";

/**
 * Salle zéro : les « archives corrompues ». Elles s'affichent sur 6 écrans (3 par mur).
 * Tant que le contenu n'en compte pas 6, les emplacements libres montrent une archive manquante
 * (affichage seulement : rien n'est ajouté au contenu).
 */
export const PREFIXE_MANQUANTE = "archive-manquante-";

export const estManquante = (o: Pick<Oeuvre, "id">) => o.id.startsWith(PREFIXE_MANQUANTE);

// Les six emplacements vides sont identiques d'un appel à l'autre : on les
// construit une fois, puis on partage les objets entre toutes les salles zéro.
const MANQUANTES: readonly Oeuvre[] = Array.from({ length: SOCLES_MAX }, (_, i): Oeuvre => {
  const n = i + 1;
  return {
    id: `${PREFIXE_MANQUANTE}${n}`,
    salle: "zero",
    annee: 2038,
    titre: `Archive n° ${n} : données illisibles`,
    statut: "corrompu",
    auteurs: "Inconnu",
    resume: "Ce souvenir n'a pas survécu au voyage. L'emplacement attend une archive.",
    description:
      "ARCHIVE MANQUANTE. Le secteur est vide, ou presque : quelques octets, une date, un bruit de fond. " +
      "Quelqu'un, quelque part, se souvient encore de ce qui était rangé ici.",
    pourquoi: "Parce qu'un trou dans la mémoire est aussi un souvenir.",
    quiz: [],
    carte: { rarete: "commune", impact: 0, audace: 0, eco: 0 },
    alt: "Un écran vert qui affiche des caractères corrompus.",
    aVerifier: false,
  };
});

export function archivesZero(oeuvres: Oeuvre[]): Oeuvre[] {
  const reelles = oeuvres.slice(0, SOCLES_MAX);
  return [...reelles, ...MANQUANTES.slice(reelles.length)];
}

/** « Authenticité : 41 % » si le texte l'annonce, sinon une valeur stable tirée de l'identifiant. */
export function authenticite(o: Pick<Oeuvre, "id" | "description">): number {
  const annonce = /authenticit[ée]\s*:\s*(\d{1,3})\s*%/i.exec(o.description);
  if (annonce) return Math.min(100, Number(annonce[1]));
  return estManquante(o) ? 0 : 7 + (hacher(o.id) % 60);
}

/** Écran ASCII d'une archive (même moteur que la version terminal). */
export function ecranArchive(o: Oeuvre, numero: number, colonnes = 40): string[] {
  const interieur = colonnes - 4;
  const pct = authenticite(o);
  const lignes = [
    centrer(`ARCHIVE CORROMPUE · #${String(numero).padStart(2, "0")}`, interieur),
    "",
    centrer(estManquante(o) ? "????" : String(o.annee), interieur),
    ...envelopper(o.titre.toUpperCase(), interieur)
      .slice(0, 3)
      .map((l) => centrer(l, interieur)),
    "─".repeat(interieur),
    ...envelopper(o.resume, interieur)
      .slice(0, 6)
      .map((l) => tronquer(l, interieur)),
    "",
    `AUTHENTICITÉ ${jauge(pct, 100, 12)} ${String(pct).padStart(3)} %`,
  ];
  return cadre(lignes, { colonnes });
}

const BLOCS = "█▓▒░#%@$&?";

/**
 * Corrompt une ligne : remplace une part `taux` (0 → 1) des caractères par des blocs.
 * Déterministe pour une même `graine` (l'écran « grésille » quand la graine change).
 */
export function corrompre(ligne: string, taux: number, graine: number): string {
  if (taux <= 0) return ligne;
  return Array.from(ligne)
    .map((c, i) => {
      if (c === " " || c === "║" || c === "═") return c;
      const h = hacher(`${graine}:${i}`) % 1000;
      return h < taux * 1000 ? BLOCS[h % BLOCS.length]! : c;
    })
    .join("");
}

/** Hachage FNV-1a 32 bits (stable, sans aléa). */
export function hacher(texte: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < texte.length; i++) {
    h ^= texte.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
