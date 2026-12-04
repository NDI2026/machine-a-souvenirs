import type { OeuvrePublique, Salle } from "@mas/content";

export type SalleDetaillee = Salle & { oeuvres: OeuvrePublique[] };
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

export const api = {
  salles: () => requete<Salle[]>("/api/salles"),
  salle: (id: string) => requete<SalleDetaillee>(`/api/salles/${encodeURIComponent(id)}`),
  session: () => requete<{ active: boolean }>("/api/session", post({})),
  moi: () => requete<{ active: boolean }>("/api/me"),
  roulette: () => requete<ResultatRoulette>("/api/roulette", post({})),
};
