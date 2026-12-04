/**
 * Ce que Fortuna sait d'une salle : son contenu textuel, et rien d'autre.
 * Type structurel (compatible avec `Oeuvre` de @mas/content) pour garder @mas/core sans dépendance au contenu.
 */
export interface OeuvreContenu {
  id: string;
  titre: string;
  annee: number;
  /** reel = fait vérifié · futur = souvenir du futur (fiction) · corrompu = fiction de la salle 0 */
  statut: "reel" | "futur" | "corrompu";
  auteurs: string;
  resume: string;
  description: string;
  pourquoi: string;
  quiz?: ReadonlyArray<{ q: string; choix: readonly string[]; bonne: number }>;
}

export interface ContenuSalle {
  id: string;
  nom: string;
  oeuvres: readonly OeuvreContenu[];
}

/** Question de retour complète, gardée côté serveur (la grille n'est jamais envoyée au client). */
export interface QuestionDeRetour {
  salleId: string;
  question: string;
  grille: string[];
  oeuvres: string[];
  source: "ia" | "local";
}

/** Ce que le client voit de la question : pas la grille (ce serait la réponse). */
export interface QuestionPublique {
  salleId: string;
  nomSalle: string;
  question: string;
  oeuvres: { id: string; titre: string }[];
}

export const fictive = (o: Pick<OeuvreContenu, "statut">): boolean => o.statut !== "reel";

export function versPublique(q: QuestionDeRetour, salle: ContenuSalle): QuestionPublique {
  const titres = new Map(salle.oeuvres.map((o) => [o.id, o.titre]));
  return {
    salleId: q.salleId,
    nomSalle: salle.nom,
    question: q.question,
    oeuvres: q.oeuvres.flatMap((id) => {
      const titre = titres.get(id);
      return titre ? [{ id, titre }] : [];
    }),
  };
}
