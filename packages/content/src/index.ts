import { z } from "zod";
import { OeuvreSchema, SalleSchema, type Oeuvre, type Salle, type SalleId } from "./schema";
import sallesJson from "../data/salles.json";
import zero from "../data/oeuvres/zero.json";
import planete from "../data/oeuvres/planete.json";
import espace from "../data/oeuvres/espace.json";
import mobilite from "../data/oeuvres/mobilite.json";
import numerique from "../data/oeuvres/numerique.json";
import societe from "../data/oeuvres/societe.json";
import loisirs from "../data/oeuvres/loisirs.json";

export * from "./schema";
export * from "./utils";

/** Un fichier JSON par salle : data/oeuvres/<salle>.json */
export const OEUVRES_BRUTES: Record<SalleId, unknown> = {
  zero,
  planete,
  espace,
  mobilite,
  numerique,
  societe,
  loisirs,
};

export interface Catalogue {
  salles: Salle[];
  oeuvres: Oeuvre[];
}

/**
 * Valide tout le contenu et vérifie sa cohérence.
 * Lève une erreur lisible (fichier + champ) si quelque chose ne va pas.
 */
export function chargerCatalogue(
  sallesBrutes: unknown = sallesJson,
  oeuvresBrutes: Record<string, unknown> = OEUVRES_BRUTES,
): Catalogue {
  const salles = z.array(SalleSchema).parse(sallesBrutes);
  const oeuvres: Oeuvre[] = [];

  for (const [fichier, contenu] of Object.entries(oeuvresBrutes)) {
    const resultat = z.array(OeuvreSchema).safeParse(contenu);
    if (!resultat.success) {
      const details = resultat.error.issues
        .map((i) => `  - [${i.path.join(".")}] ${i.message}`)
        .join("\n");
      throw new Error(`Contenu invalide dans data/oeuvres/${fichier}.json :\n${details}`);
    }
    for (const oeuvre of resultat.data) {
      if (oeuvre.salle !== fichier) {
        throw new Error(
          `L'œuvre « ${oeuvre.id} » est dans ${fichier}.json mais déclare la salle « ${oeuvre.salle} »`,
        );
      }
      oeuvres.push(oeuvre);
    }
  }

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
