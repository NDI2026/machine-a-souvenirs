import {
  FichierCatalogueSchema,
  idDepuisImage,
  OeuvreCatalogueSchema,
  versId,
  type OeuvreCatalogue,
  type OeuvreCatalogueSaisie,
  type SalleCatalogue,
  type SalleCatalogueSaisie,
} from "../models/catalogue.model";

/** Résultat d'une écriture : la donnée, ou la raison du refus. */
export type Ecriture<T> =
  { ok: true; valeur: T } | { ok: false; raison: "introuvable" | "conflit"; message: string };

const introuvable = (message: string) => ({ ok: false, raison: "introuvable", message }) as const;
const conflit = (message: string) => ({ ok: false, raison: "conflit", message }) as const;

/**
 * Catalogue éditable des salles et œuvres, gardé en mémoire (comme les sessions) :
 * un redémarrage revient au contenu de l'équipe (@mas/content).
 * Les identifiants d'œuvre sont uniques dans tout le musée.
 */
export interface CatalogueService {
  listerSalles(): SalleCatalogue[];
  lireSalle(id: string): SalleCatalogue | undefined;
  creerSalle(saisie: SalleCatalogueSaisie): Ecriture<SalleCatalogue>;
  remplacerSalle(id: string, saisie: SalleCatalogueSaisie): Ecriture<SalleCatalogue>;
  renommerSalle(id: string, nom: string): Ecriture<SalleCatalogue>;
  supprimerSalle(id: string): Ecriture<SalleCatalogue>;

  lireOeuvre(id: string): OeuvreCatalogue | undefined;
  creerOeuvre(salleId: string, saisie: OeuvreCatalogueSaisie): Ecriture<OeuvreCatalogue>;
  remplacerOeuvre(id: string, saisie: OeuvreCatalogueSaisie): Ecriture<OeuvreCatalogue>;
  supprimerOeuvre(id: string): Ecriture<OeuvreCatalogue>;
}

/** Copie profonde : un appelant ne peut pas modifier le catalogue sans passer par le service. */
const copie = <T>(valeur: T): T => structuredClone(valeur);

/** Bornes du catalogue en mémoire. */
export const MAX_SALLES = 50;
export const MAX_OEUVRES_PAR_SALLE = 50;

/**
 * Lit le fichier de l'équipe contenu (champ « chemin de l'image ») et le valide.
 * Lève une erreur lisible au démarrage si une œuvre est invalide.
 */
export function lireFichierCatalogue(brut: unknown): SalleCatalogueSaisie[] {
  return FichierCatalogueSchema.parse(brut).map((salle) => ({
    id: versId(salle.nom),
    nom: salle.nom,
    oeuvres: salle.oeuvres.map(({ "chemin de l'image": image, ...reste }, i) => {
      const oeuvre = OeuvreCatalogueSchema.safeParse({ ...reste, image });
      if (!oeuvre.success) {
        const details = oeuvre.error.issues.map((e) => `[${e.path.join(".")}] ${e.message}`);
        throw new Error(
          `Œuvre n°${i + 1} de la salle « ${salle.nom} » invalide : ${details.join(", ")}`,
        );
      }
      return oeuvre.data;
    }),
  }));
}

export function creerCatalogueService(initial: SalleCatalogueSaisie[] = []): CatalogueService {
  /** Ordre d'insertion conservé : c'est l'ordre d'affichage. */
  const salles = new Map<string, SalleCatalogue>();
  /** Index œuvre → salle, pour les routes /oeuvres/:id. */
  const salleDeLOeuvre = new Map<string, string>();

  const preparerOeuvre = (salleId: string, saisie: OeuvreCatalogueSaisie): OeuvreCatalogue => ({
    ...saisie,
    id: saisie.id ?? idDepuisImage(saisie.image),
    salle: salleId,
  });

  /** Vérifie qu'aucun id d'œuvre n'est en double, ni entre elles ni avec le reste du musée. */
  const idsEnConflit = (
    oeuvres: OeuvreCatalogue[],
    salleRemplacee?: string,
  ): string | undefined => {
    const vus = new Set<string>();
    for (const { id } of oeuvres) {
      const ailleurs = salleDeLOeuvre.get(id);
      if (vus.has(id) || (ailleurs !== undefined && ailleurs !== salleRemplacee)) return id;
      vus.add(id);
    }
    return undefined;
  };

  const enregistrerSalle = (salle: SalleCatalogue) => {
    salles.set(salle.id, salle);
    for (const oeuvre of salle.oeuvres) salleDeLOeuvre.set(oeuvre.id, salle.id);
  };

  const oublierOeuvresDe = (salle: SalleCatalogue) => {
    for (const oeuvre of salle.oeuvres) salleDeLOeuvre.delete(oeuvre.id);
  };

  const service: CatalogueService = {
    listerSalles: () => copie([...salles.values()]),
    lireSalle: (id) => {
      const salle = salles.get(id);
      return salle && copie(salle);
    },

    creerSalle(saisie) {
      const id = saisie.id ?? versId(saisie.nom);
      if (!id) return conflit("Impossible de tirer un identifiant de ce nom");
      if (salles.has(id)) return conflit(`La salle « ${id} » existe déjà`);
      if (salles.size >= MAX_SALLES) return conflit(`Le musée compte déjà ${MAX_SALLES} salles`);
      const oeuvres = saisie.oeuvres.map((o) => preparerOeuvre(id, o));
      const doublon = idsEnConflit(oeuvres);
      if (doublon) return conflit(`L'œuvre « ${doublon} » existe déjà`);
      enregistrerSalle({ id, nom: saisie.nom, oeuvres });
      return { ok: true, valeur: copie(salles.get(id)!) };
    },

    remplacerSalle(id, saisie) {
      const actuelle = salles.get(id);
      if (!actuelle) return introuvable("Salle introuvable");
      if (saisie.id !== undefined && saisie.id !== id) return conflit("L'id ne peut pas changer");
      const oeuvres = saisie.oeuvres.map((o) => preparerOeuvre(id, o));
      const doublon = idsEnConflit(oeuvres, id);
      if (doublon) return conflit(`L'œuvre « ${doublon} » existe déjà`);
      oublierOeuvresDe(actuelle);
      enregistrerSalle({ id, nom: saisie.nom, oeuvres });
      return { ok: true, valeur: copie(salles.get(id)!) };
    },

    renommerSalle(id, nom) {
      const salle = salles.get(id);
      if (!salle) return introuvable("Salle introuvable");
      salle.nom = nom;
      return { ok: true, valeur: copie(salle) };
    },

    supprimerSalle(id) {
      const salle = salles.get(id);
      if (!salle) return introuvable("Salle introuvable");
      oublierOeuvresDe(salle);
      salles.delete(id);
      return { ok: true, valeur: salle };
    },

    lireOeuvre(id) {
      const salleId = salleDeLOeuvre.get(id);
      const oeuvre = salleId ? salles.get(salleId)?.oeuvres.find((o) => o.id === id) : undefined;
      return oeuvre && copie(oeuvre);
    },

    creerOeuvre(salleId, saisie) {
      const salle = salles.get(salleId);
      if (!salle) return introuvable("Salle introuvable");
      if (salle.oeuvres.length >= MAX_OEUVRES_PAR_SALLE) {
        return conflit(`La salle compte déjà ${MAX_OEUVRES_PAR_SALLE} œuvres`);
      }
      const oeuvre = preparerOeuvre(salleId, saisie);
      if (salleDeLOeuvre.has(oeuvre.id)) return conflit(`L'œuvre « ${oeuvre.id} » existe déjà`);
      salle.oeuvres.push(oeuvre);
      salleDeLOeuvre.set(oeuvre.id, salleId);
      return { ok: true, valeur: copie(oeuvre) };
    },

    remplacerOeuvre(id, saisie) {
      const salleId = salleDeLOeuvre.get(id);
      const salle = salleId ? salles.get(salleId) : undefined;
      const index = salle?.oeuvres.findIndex((o) => o.id === id) ?? -1;
      if (!salle || index < 0) return introuvable("Œuvre introuvable");
      if (saisie.id !== undefined && saisie.id !== id) return conflit("L'id ne peut pas changer");
      const oeuvre = { ...saisie, id, salle: salle.id };
      salle.oeuvres[index] = oeuvre;
      return { ok: true, valeur: copie(oeuvre) };
    },

    supprimerOeuvre(id) {
      const salleId = salleDeLOeuvre.get(id);
      const salle = salleId ? salles.get(salleId) : undefined;
      const index = salle?.oeuvres.findIndex((o) => o.id === id) ?? -1;
      if (!salle || index < 0) return introuvable("Œuvre introuvable");
      const [oeuvre] = salle.oeuvres.splice(index, 1);
      salleDeLOeuvre.delete(id);
      return { ok: true, valeur: oeuvre! };
    },
  };

  for (const salle of initial) {
    const resultat = service.creerSalle(salle);
    if (!resultat.ok) throw new Error(`Catalogue initial invalide : ${resultat.message}`);
  }
  return service;
}
