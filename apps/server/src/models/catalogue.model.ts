import { z } from "zod";

/**
 * Catalogue éditable du musée (routes CRUD /api/catalogue).
 * Format d'entrée : le contenu de l'équipe (@mas/content), où chaque œuvre porte un « chemin de l'image ».
 * Côté API, ce champ s'appelle `image` et chaque élément reçoit un `id` stable.
 */

/** Identifiant en kebab-case : « espace », « trou-noir-2019 ». Ancré, sans retour arrière. */
export const IdCatalogueSchema = z
  .string()
  .min(1)
  .max(60)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "id attendu en kebab-case : ex. trou-noir-2019");

/** Nom de fichier simple : pas de dossier, donc pas de « ../ » possible. */
const ImageSchema = z
  .string()
  .max(100)
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*\.(?:png|jpe?g|webp)$/,
    "fichier image attendu : ex. dart-2022.png",
  );

const texte = (max: number) => z.string().trim().min(1).max(max);

export const QuizCatalogueSchema = z
  .object({
    q: texte(300),
    choix: z.array(texte(200)).min(2).max(4),
    bonne: z.number().int().min(0),
  })
  .refine((quiz) => quiz.bonne < quiz.choix.length, {
    message: "`bonne` doit être l'index d'un des choix",
    path: ["bonne"],
  });

/** Corps attendu pour créer ou remplacer une œuvre. */
export const OeuvreCatalogueSchema = z.object({
  id: IdCatalogueSchema.optional(),
  nom: texte(120),
  image: ImageSchema,
  annee: z.number().int().min(2006).max(2046),
  statut: z.enum(["reel", "futur", "corrompu"]),
  pourquoi: texte(500),
  description: texte(2000),
  quiz: z.array(QuizCatalogueSchema).max(10).default([]),
});
export type OeuvreCatalogueSaisie = z.infer<typeof OeuvreCatalogueSchema>;
export type OeuvreCatalogue = OeuvreCatalogueSaisie & { id: string; salle: string };

/** Corps attendu pour créer ou remplacer une salle (ses œuvres sont facultatives). */
export const SalleCatalogueSchema = z.object({
  id: IdCatalogueSchema.optional(),
  nom: texte(60),
  oeuvres: z.array(OeuvreCatalogueSchema).max(50).default([]),
});
export type SalleCatalogueSaisie = z.infer<typeof SalleCatalogueSchema>;
export interface SalleCatalogue {
  id: string;
  nom: string;
  oeuvres: OeuvreCatalogue[];
}

/** Renommage partiel d'une salle (PATCH). */
export const MajSalleCatalogueSchema = z.object({ nom: texte(60) });

/** Format du fichier de l'équipe contenu (packages/content/data/salle.json). */
export const FichierCatalogueSchema = z.array(
  z.object({
    nom: z.string(),
    oeuvres: z.array(z.object({ "chemin de l'image": z.string() }).catchall(z.unknown())),
  }),
);

/** « Planète & Énergie » → « planete-energie » : sans accents ni ponctuation. */
export function versId(texteLibre: string): string {
  return texteLibre
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .join("-")
    .slice(0, 60);
}

/** Identifiant d'une œuvre : son image sans extension (« dart-2022.png » → « dart-2022 »). */
export function idDepuisImage(image: string): string {
  const point = image.lastIndexOf(".");
  return versId(point > 0 ? image.slice(0, point) : image);
}
