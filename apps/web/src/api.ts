import type { OeuvrePublique, Salle } from "@mas/content";
import { FORME_ID_SALLE } from "./logic/navigation";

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

/**
 * Chemin d'API d'une salle. L'identifiant vient de l'URL de la page : on n'accepte que la forme
 * d'un vrai identifiant, sinon « .. » (que encodeURIComponent laisse passer) ferait sortir la
 * requête de /api/salles vers une autre route de l'API.
 */
function cheminSalle(id: string, suite = ""): string {
  if (!FORME_ID_SALLE.test(id))
    throw new Error(`Identifiant de salle invalide : ${JSON.stringify(id)}`);
  return `/api/salles/${id}${suite}`;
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
  // async : un identifiant invalide devient un rejet de promesse, rattrapé par le .catch de l'appelant.
  salle: async (id: string) => requete<SalleDetaillee>(cheminSalle(id)),
  session: () => requete<{ active: boolean }>("/api/session", post({})),
  moi: () => requete<{ active: boolean }>("/api/me"),
  roulette: () => requete<ResultatRoulette>("/api/roulette", post({})),
  questionnaire: async (salleId: string) =>
    requete<{ questions: QuestionPosee[] }>(cheminSalle(salleId, "/questionnaire")),
  verifierQuestionnaire: async (salleId: string, reponses: { id: string; texte: string }[]) =>
    requete<{ resultats: ResultatQuestion[] }>(
      cheminSalle(salleId, "/questionnaire"),
      post({ reponses }),
    ),
};
