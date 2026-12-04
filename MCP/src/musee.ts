import type { Oeuvre, Salle } from "@mas/content";
import type { Rng } from "@mas/core";

/**
 * Ce que le serveur MCP lit du musée : la même interface que `MuseeService` du serveur,
 * pour que l'IA voie exactement le contenu du site 3D et de la version curl.
 */
export interface MuseeLecture {
  listerSalles(): Salle[];
  trouverSalle(id: string): Salle | undefined;
  oeuvresDeSalle(salleId: string): Oeuvre[];
  trouverOeuvre(id: string): Oeuvre | undefined;
}

export interface DependancesMcp {
  musee: MuseeLecture;
  /** Hasard de la roulette : le même générateur cryptographique que le site. */
  rng: Rng;
  /** Secret qui signe les jetons de Fortuna (aléatoire à chaque démarrage par défaut). */
  secret: string;
  maintenant?: () => number;
  /** Lancers de roulette permis par minute, pour tout le serveur (30 par défaut). */
  lancersParMinute?: number;
}

/** Toutes les œuvres du musée, salle après salle. */
export function toutesLesOeuvres(musee: MuseeLecture): Oeuvre[] {
  return musee.listerSalles().flatMap((s) => musee.oeuvresDeSalle(s.id));
}

/** « Planète & Énergie » → « planete energie » : sans accents, majuscules ni ponctuation. */
export function normaliser(texte: string): string {
  return texte
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Adresses du site : les mêmes pour le navigateur (3D) et pour curl (texte). */
export const liens = (base: string) => ({
  salle: (salleId: string) => `${base}/salle/${salleId}`,
  oeuvre: (o: Pick<Oeuvre, "id" | "salle">) => `${base}/salle/${o.salle}?oeuvre=${o.id}`,
});

export const LIBELLES_STATUT = {
  reel: "RÉEL",
  futur: "SOUVENIR DU FUTUR",
  corrompu: "ARCHIVE CORROMPUE",
} as const;

/** Une œuvre telle que l'IA la reçoit : des données à citer, avec leur lien. */
export function fiche(o: Oeuvre, base: string) {
  return {
    id: o.id,
    titre: o.titre,
    annee: o.annee,
    salle: o.salle,
    statut: o.statut,
    statut_libelle: LIBELLES_STATUT[o.statut],
    resume: o.resume,
    lien: liens(base).oeuvre(o),
  };
}
