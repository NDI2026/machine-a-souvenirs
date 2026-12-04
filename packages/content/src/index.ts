import { z } from "zod";
import { OeuvreSchema, SalleSchema, type Oeuvre, type Salle } from "./schema";
import { depuisFichierEquipe } from "./equipe";
import sallesJson from "../data/salles.json";
import contenuJson from "../data/salle.json";

export * from "./schema";
export * from "./utils";
export * from "./equipe";

/** Contenu rédigé par l'équipe : toutes les salles et leurs œuvres (data/salle.json). */
export const CONTENU_BRUT: unknown = contenuJson;

export interface Catalogue {
  salles: Salle[];
  oeuvres: Oeuvre[];
}

/**
 * Valide tout le contenu et vérifie sa cohérence.
 * Lève une erreur lisible (salle, œuvre, champ) si quelque chose ne va pas.
 */
export function chargerCatalogue(
  sallesBrutes: unknown = sallesJson,
  contenuBrut: unknown = CONTENU_BRUT,
): Catalogue {
  const salles = z.array(SalleSchema).parse(sallesBrutes);
  const oeuvres: Oeuvre[] = depuisFichierEquipe(contenuBrut).map((o) => OeuvreSchema.parse(o));

  const ids = new Set<string>();
  for (const oeuvre of oeuvres) {
    if (ids.has(oeuvre.id)) throw new Error(`Identifiant d'œuvre en double : ${oeuvre.id}`);
    ids.add(oeuvre.id);
  }

  const idsSalles = new Set(salles.map((s) => s.id));
  for (const oeuvre of oeuvres) {
    if (!idsSalles.has(oeuvre.salle)) {
      throw new Error(`L'œuvre « ${oeuvre.id} » pointe vers une salle inconnue : ${oeuvre.salle}`);
    }
  }

  oeuvres.sort((a, b) => a.annee - b.annee);
  return { salles, oeuvres };
}

const catalogue = chargerCatalogue();

export const getSalles = (): Salle[] => catalogue.salles;
export const getSalle = (id: string): Salle | undefined =>
  catalogue.salles.find((s) => s.id === id);
export const getOeuvres = (salleId: string): Oeuvre[] =>
  catalogue.oeuvres.filter((o) => o.salle === salleId);
export const getOeuvre = (id: string): Oeuvre | undefined =>
  catalogue.oeuvres.find((o) => o.id === id);
