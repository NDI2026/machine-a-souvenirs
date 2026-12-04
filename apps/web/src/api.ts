import type { Oeuvre, Salle } from "@mas/content";

export type SalleDetaillee = Salle & { oeuvres: Oeuvre[] };
export interface ResultatRoulette {
  case: number;
  salle: string;
  nom: string;
}

async function requete<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) throw new Error(`${init?.method ?? "GET"} ${url} → ${res.status}`);
  return (await res.json()) as T;
}

const post = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});

/** Question de retour de Fortuna, telle que le serveur l'expose (sans la grille). */
export interface QuestionDeRetour {
  salleId: string;
  nomSalle: string;
  question: string;
  oeuvres: { id: string; titre: string }[];
}

export type Niveau = "juste" | "partiel" | "a_revoir";

export interface Verdict {
  verdict: Niveau;
  points_couverts: string[];
  points_manquants: string[];
  feedback: string;
  oeuvre_a_revoir?: string;
  source: "ia" | "local";
}

export type ResultatReponse =
  | { type: "verdict"; verdict: Verdict }
  /** Réponse refusée avant l'IA (vide, trop longue…) : `message` dit quoi corriger. */
  | { type: "refus"; message: string }
  /** Trop d'essais d'affilée (429). */
  | { type: "pause" }
  /** Plus de question en attente (409). */
  | { type: "sans_question" };

/** Réponse 204 (rien à renvoyer) → null. */
async function requeteOptionnelle<T>(url: string, init?: RequestInit): Promise<T | null> {
  const res = await fetch(url, init);
  if (res.status === 204) return null;
  if (!res.ok) throw new Error(`${init?.method ?? "GET"} ${url} → ${res.status}`);
  return (await res.json()) as T;
}

async function repondre(texte: string): Promise<ResultatReponse> {
  const res = await fetch("/api/fortuna/reponse", post({ texte }));
  if (res.ok) return { type: "verdict", verdict: (await res.json()) as Verdict };
  if (res.status === 429) return { type: "pause" };
  if (res.status === 409) return { type: "sans_question" };
  if (res.status === 400 || res.status === 413) {
    const corps = (await res.json()) as { erreur?: unknown };
    if (typeof corps.erreur === "string") return { type: "refus", message: corps.erreur };
  }
  throw new Error(`POST /api/fortuna/reponse → ${res.status}`);
}

export const api = {
  salles: () => requete<Salle[]>("/api/salles"),
  salle: (id: string) => requete<SalleDetaillee>(`/api/salles/${encodeURIComponent(id)}`),
  session: () => requete<{ active: boolean }>("/api/session", post({})),
  moi: () => requete<{ active: boolean }>("/api/me"),
  roulette: () => requete<ResultatRoulette>("/api/roulette", post({})),
  /** Signale l'entrée dans une salle (ouvre une session anonyme au besoin). */
  entree: (salleId: string) =>
    requeteOptionnelle<never>("/api/visite/entree", post({ salleId })).then(() => undefined),
  /** Retour au hall : la question de retour de Fortuna, ou null. */
  sortie: () => requeteOptionnelle<QuestionDeRetour>("/api/visite/sortie", post({})),
  repondre,
};
