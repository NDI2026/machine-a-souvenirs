import type { Oeuvre } from "./schema";

/** Nom du fichier 3D d'une œuvre (convention : `<id>.glb`). Sans dépendance : utilisable côté web. */
export const fichierModele = (oeuvre: Pick<Oeuvre, "id" | "modele">): string =>
  oeuvre.modele ?? `${oeuvre.id}.glb`;

/** Œuvre telle que les clients la reçoivent : sans les questions ouvertes (ni leurs réponses). */
export type OeuvrePublique = Omit<Oeuvre, "questions">;

/** Retire les questions ouvertes : le questionnaire de sortie les sert à part, sans les réponses. */
export function versPublique({ questions: _questions, ...publique }: Oeuvre): OeuvrePublique {
  return publique;
}
