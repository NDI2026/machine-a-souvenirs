import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  getSalle,
  type Oeuvre as OeuvreCatalogue,
  type Salle as SalleCatalogue,
  type SalleId,
} from "@mas/content";
import type { MuseeService } from "./musee.service";

// --- Interfaces TypeScript basées sur le nouveau apps/server/data/salle.json ---

export interface QuestionQuiz {
  q: string;
  choix: string[];
  bonne: number;
}

export interface CarteJson {
  rarete: "commune" | "rare" | "epique" | "legendaire";
  impact: number;
  audace: number;
  eco: number;
}

export interface CreditJson {
  auteur: string;
  licence: string;
  source?: string;
}

export interface Oeuvre {
  nom: string;
  "chemin de l'image": string;
  annee: number;
  statut: "reel" | "futur" | "corrompu";
  pourquoi: string;
  description: string;
  quiz: QuestionQuiz[];
  auteurs: string;
  resume: string;
  alt: string;
  artefact: string;
  carte: CarteJson;
  credit?: CreditJson;
}

export interface Salle {
  nom: string;
  oeuvres: Oeuvre[];
}

export interface OeuvreTerminal extends OeuvreCatalogue {
  artefact?: string;
  credit?: CreditJson;
  cheminImage?: string;
}

// --- Chargement des données depuis apps/server/data/salle.json ---

const __dirname = dirname(fileURLToPath(import.meta.url));
const cheminJson = resolve(__dirname, "../../data/salle.json");

const sallesData: Salle[] = JSON.parse(readFileSync(cheminJson, "utf-8"));

/** Normalise une chaîne pour comparer sans casse ni accents (ex: "Mobilité" -> "mobilite"). */
export function normaliser(texte: string): string {
  return texte
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function slugDepuisImage(cheminImage: string, nomSecours: string): string {
  const base = cheminImage.replace(/\.[^.]+$/, "").trim();
  if (base) return base;
  return normaliser(nomSecours)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function versSalleCatalogue(salleJson: Salle): SalleCatalogue {
  const idBrut = normaliser(salleJson.nom) as SalleId;
  const meta = getSalle(idBrut);
  if (meta) {
    return {
      ...meta,
      // On garde "Archives Corrompues" pour la salle secrète, et le nom du JSON sinon.
      nom: meta.secrete ? meta.nom : salleJson.nom,
    };
  }
  return {
    id: idBrut,
    nom: salleJson.nom,
    couleur: "#eab308",
    intro: `Bienvenue dans la salle ${salleJson.nom}.`,
    machine: "Machine à souvenirs",
    secrete: idBrut === "zero",
  };
}

function versOeuvreTerminal(oeuvreJson: Oeuvre, salleId: SalleId): OeuvreTerminal {
  return {
    id: slugDepuisImage(oeuvreJson["chemin de l'image"], oeuvreJson.nom),
    salle: salleId,
    annee: oeuvreJson.annee,
    titre: oeuvreJson.nom,
    statut: oeuvreJson.statut,
    auteurs: oeuvreJson.auteurs,
    resume: oeuvreJson.resume,
    description: oeuvreJson.description,
    pourquoi: oeuvreJson.pourquoi,
    quiz: oeuvreJson.quiz,
    carte: oeuvreJson.carte,
    alt: oeuvreJson.alt,
    aVerifier: false,
    artefact: oeuvreJson.artefact,
    credit: oeuvreJson.credit,
    cheminImage: oeuvreJson["chemin de l'image"],
  };
}

const catalogueTerminal = (() => {
  const salles = sallesData.map(versSalleCatalogue);
  const oeuvres: OeuvreTerminal[] = sallesData.flatMap((s) => {
    const salleId = normaliser(s.nom) as SalleId;
    return s.oeuvres.map((o) => versOeuvreTerminal(o, salleId));
  });
  return { salles, oeuvres };
})();

/** Adaptateur `MuseeService` alimenté par `apps/server/data/salle.json` pour le terminal. */
export const museeTerminalService: MuseeService = {
  listerSalles: () => catalogueTerminal.salles,
  trouverSalle: (id: string) => {
    const cible = normaliser(id);
    return catalogueTerminal.salles.find(
      (s) => s.id === id || normaliser(s.id) === cible || normaliser(s.nom) === cible,
    );
  },
  oeuvresDeSalle: (salleId: string) =>
    catalogueTerminal.oeuvres.filter((o) => o.salle === normaliser(salleId)),
  trouverOeuvre: (id: string) => catalogueTerminal.oeuvres.find((o) => o.id === id),
};

// --- Getters (Lecture seule) ---

/** Récupère toutes les salles avec leurs œuvres complètes. */
export function getAllSalles(): Salle[] {
  return sallesData;
}

/** Récupère uniquement la liste des noms des salles. */
export function getNomsSalles(): string[] {
  return sallesData.map((salle) => salle.nom);
}

/** Récupère une salle par son nom (insensible à la casse et aux accents). */
export function getSalleByNom(nomSalle: string): Salle | undefined {
  const cible = normaliser(nomSalle);
  return sallesData.find((salle) => normaliser(salle.nom) === cible);
}

/** Récupère toutes les œuvres de toutes les salles à plat (enrichies du nom de la salle). */
export function getAllOeuvres(): (Oeuvre & { salle: string })[] {
  return sallesData.flatMap((salle) =>
    salle.oeuvres.map((oeuvre) => ({
      ...oeuvre,
      salle: salle.nom,
    })),
  );
}

/** Récupère toutes les œuvres appartenant à une salle donnée. */
export function getOeuvresBySalle(nomSalle: string): Oeuvre[] {
  const salle = getSalleByNom(nomSalle);
  return salle ? salle.oeuvres : [];
}

/** Récupère une œuvre précise par son nom (insensible à la casse et aux accents). */
export function getOeuvreByNom(nomOeuvre: string): (Oeuvre & { salle: string }) | undefined {
  const cible = normaliser(nomOeuvre);
  for (const salle of sallesData) {
    const oeuvre = salle.oeuvres.find((o) => normaliser(o.nom) === cible);
    if (oeuvre) {
      return { ...oeuvre, salle: salle.nom };
    }
  }
  return undefined;
}

/** Récupère les œuvres filtrées par statut ("reel", "futur" ou "corrompu"). */
export function getOeuvresByStatut(
  statut: "reel" | "futur" | "corrompu",
): (Oeuvre & { salle: string })[] {
  return getAllOeuvres().filter((oeuvre) => oeuvre.statut === statut);
}

/** Récupère les œuvres d'une année précise. */
export function getOeuvresByAnnee(annee: number): (Oeuvre & { salle: string })[] {
  return getAllOeuvres().filter((oeuvre) => oeuvre.annee === annee);
}

/** Récupère toutes les questions de quiz (avec le nom de l'œuvre et de la salle associées). */
export function getAllQuiz(): (QuestionQuiz & { oeuvre: string; salle: string })[] {
  return getAllOeuvres().flatMap((oeuvre) =>
    oeuvre.quiz.map((question) => ({
      ...question,
      oeuvre: oeuvre.nom,
      salle: oeuvre.salle,
    })),
  );
}
