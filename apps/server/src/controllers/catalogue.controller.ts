import type { Context } from "hono";
import type { z } from "zod";
import type { EnvCorpsJson } from "../middlewares/corps-json.middleware";
import {
  MajSalleCatalogueSchema,
  OeuvreCatalogueSchema,
  SalleCatalogueSchema,
} from "../models/catalogue.model";
import type { CatalogueService, Ecriture } from "../services/catalogue.service";

/** Erreurs de validation lisibles : « [oeuvres.0.annee] … ». */
function detailsValidation(erreur: z.ZodError): string[] {
  return erreur.issues.map((i) => `[${i.path.join(".")}] ${i.message}`);
}

/** Réponse d'une écriture : 404 si la cible n'existe pas, 409 si elle entre en conflit. */
function repondre<T>(c: Context, resultat: Ecriture<T>, statutOk: 200 | 201 = 200) {
  if (resultat.ok) return c.json(resultat.valeur, statutOk);
  return c.json({ erreur: resultat.message }, resultat.raison === "introuvable" ? 404 : 409);
}

const id = (c: Context, nom = "id") => String(c.req.param(nom));

/** CRUD des salles et œuvres : /api/catalogue/… */
export function creerCatalogueController(catalogue: CatalogueService) {
  /** Valide le corps avec `schema`, puis passe les données à `ecrire`. */
  const avecCorps =
    <S extends z.ZodType, T>(
      schema: S,
      ecrire: (c: Context<EnvCorpsJson>, donnees: z.infer<S>) => Ecriture<T>,
      statutOk: 200 | 201 = 200,
    ) =>
    (c: Context<EnvCorpsJson>) => {
      const corps = schema.safeParse(c.var.corps);
      if (!corps.success) {
        return c.json({ erreur: "Corps invalide", details: detailsValidation(corps.error) }, 400);
      }
      return repondre(c, ecrire(c, corps.data), statutOk);
    };

  return {
    /** GET /api/catalogue/salles */
    listerSalles: (c: Context) => c.json(catalogue.listerSalles()),

    /** GET /api/catalogue/salles/:id */
    lireSalle: (c: Context) => {
      const salle = catalogue.lireSalle(id(c));
      return salle ? c.json(salle) : c.json({ erreur: "Salle introuvable" }, 404);
    },

    /** POST /api/catalogue/salles */
    creerSalle: avecCorps(SalleCatalogueSchema, (_c, s) => catalogue.creerSalle(s), 201),

    /** PUT /api/catalogue/salles/:id : remplace la salle et toutes ses œuvres. */
    remplacerSalle: avecCorps(SalleCatalogueSchema, (c, s) => catalogue.remplacerSalle(id(c), s)),

    /** PATCH /api/catalogue/salles/:id : renomme la salle. */
    renommerSalle: avecCorps(MajSalleCatalogueSchema, (c, { nom }) =>
      catalogue.renommerSalle(id(c), nom),
    ),

    /** DELETE /api/catalogue/salles/:id : supprime la salle et ses œuvres. */
    supprimerSalle: (c: Context) => repondre(c, catalogue.supprimerSalle(id(c))),

    /** GET /api/catalogue/salles/:id/oeuvres */
    oeuvresDeSalle: (c: Context) => {
      const salle = catalogue.lireSalle(id(c));
      return salle ? c.json(salle.oeuvres) : c.json({ erreur: "Salle introuvable" }, 404);
    },

    /** POST /api/catalogue/salles/:id/oeuvres */
    creerOeuvre: avecCorps(OeuvreCatalogueSchema, (c, o) => catalogue.creerOeuvre(id(c), o), 201),

    /** GET /api/catalogue/oeuvres/:id */
    lireOeuvre: (c: Context) => {
      const oeuvre = catalogue.lireOeuvre(id(c));
      return oeuvre ? c.json(oeuvre) : c.json({ erreur: "Œuvre introuvable" }, 404);
    },

    /** PUT /api/catalogue/oeuvres/:id */
    remplacerOeuvre: avecCorps(OeuvreCatalogueSchema, (c, o) =>
      catalogue.remplacerOeuvre(id(c), o),
    ),

    /** DELETE /api/catalogue/oeuvres/:id */
    supprimerOeuvre: (c: Context) => repondre(c, catalogue.supprimerOeuvre(id(c))),
  };
}

export type CatalogueController = ReturnType<typeof creerCatalogueController>;
