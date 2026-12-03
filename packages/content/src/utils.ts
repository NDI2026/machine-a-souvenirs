import type { Oeuvre } from "./schema";

/** Nom du fichier 3D d'une œuvre (convention : `<id>.glb`). Sans dépendance : utilisable côté web. */
export const fichierModele = (oeuvre: Pick<Oeuvre, "id" | "modele">): string =>
  oeuvre.modele ?? `${oeuvre.id}.glb`;
