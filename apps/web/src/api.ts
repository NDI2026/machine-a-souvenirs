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

export const api = {
  salles: () => requete<Salle[]>("/api/salles"),
  salle: (id: string) => requete<SalleDetaillee>(`/api/salles/${encodeURIComponent(id)}`),
  session: (pseudo?: string) => requete<{ pseudo: string }>("/api/session", post({ pseudo })),
  moi: () => requete<{ pseudo: string }>("/api/me"),
  roulette: () => requete<ResultatRoulette>("/api/roulette", post({})),
};
