import { getOeuvre, getOeuvres, getSalle, getSalles, type Oeuvre, type Salle } from "@mas/content";

/** Accès au contenu du musée (salles et œuvres), quelle que soit l'interface : web, curl ou IA. */
export interface MuseeService {
  listerSalles(): Salle[];
  trouverSalle(id: string): Salle | undefined;
  oeuvresDeSalle(salleId: string): Oeuvre[];
  trouverOeuvre(id: string): Oeuvre | undefined;
}

/** Implémentation sur le catalogue validé de @mas/content. */
export const museeService: MuseeService = {
  listerSalles: getSalles,
  trouverSalle: getSalle,
  oeuvresDeSalle: getOeuvres,
  trouverOeuvre: getOeuvre,
};
