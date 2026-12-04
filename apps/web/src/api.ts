import type { OeuvrePublique, Salle } from "@mas/content";

export type SalleDetaillee = Salle & { oeuvres: OeuvrePublique[] };
export interface ResultatRoulette {
  case: number;
  salle: string;
  nom: string;
}

/** Question du questionnaire de sortie, sans sa réponse attendue (gardée par le serveur). */
export interface QuestionPosee {
  id: string;
  question: string;
  oeuvre: { id: string; titre: string };
}

/** Verdict d'une réponse : la bonne réponse n'est donnée que si c'est faux. */
export interface ResultatQuestion {
  id: string;
  question: string;
  juste: boolean;
  bonneReponse?: string;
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

export const api = {
  salles: () => requete<Salle[]>("/api/salles"),
  salle: (id: string) => requete<SalleDetaillee>(`/api/salles/${encodeURIComponent(id)}`),
  session: () => requete<{ active: boolean }>("/api/session", post({})),
  moi: () => requete<{ active: boolean }>("/api/me"),
  roulette: () => requete<ResultatRoulette>("/api/roulette", post({})),
  questionnaire: (salleId: string) =>
    requete<{ questions: QuestionPosee[] }>(
      `/api/salles/${encodeURIComponent(salleId)}/questionnaire`,
    ),
  verifierQuestionnaire: (salleId: string, reponses: { id: string; texte: string }[]) =>
    requete<{ resultats: ResultatQuestion[] }>(
      `/api/salles/${encodeURIComponent(salleId)}/questionnaire`,
      post({ reponses }),
    ),
};
