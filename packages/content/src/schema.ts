import { z } from "zod";

/** Identifiants des salles. `zero` = salle secrète (Archives Corrompues). */
export const SALLE_IDS = [
  "zero",
  "planete",
  "espace",
  "mobilite",
  "numerique",
  "societe",
  "loisirs",
] as const;
export const SalleIdSchema = z.enum(SALLE_IDS);
export type SalleId = z.infer<typeof SalleIdSchema>;

const couleurHex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "couleur attendue au format #rrggbb");
const slug = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "id attendu en kebab-case : ex. jwst-2021");

export const SalleSchema = z.object({
  id: SalleIdSchema,
  nom: z.string().min(1),
  couleur: couleurHex,
  intro: z.string().min(1),
  machine: z.string().min(1),
  secrete: z.boolean().default(false),
});
export type Salle = z.infer<typeof SalleSchema>;

export const QuizSchema = z
  .object({
    q: z.string().min(1),
    choix: z.array(z.string().min(1)).min(2).max(4),
    bonne: z.number().int().min(0),
  })
  .refine((quiz) => quiz.bonne < quiz.choix.length, {
    message: "`bonne` doit être l'index d'un des choix",
  });

/**
 * Question ouverte du questionnaire de sortie de salle : le visiteur répond librement, et l'IA
 * juge sa réponse (juste ou faux) en la comparant à `reponse`, qui ne quitte jamais le serveur.
 */
export const QuestionOuverteSchema = z.object({
  q: z.string().trim().min(1).max(300),
  reponse: z.string().trim().min(1).max(300),
});
export type QuestionOuverte = z.infer<typeof QuestionOuverteSchema>;

export const CarteSchema = z.object({
  rarete: z.enum(["commune", "rare", "epique", "legendaire"]),
  impact: z.number().int().min(0).max(10),
  audace: z.number().int().min(0).max(10),
  eco: z.number().int().min(0).max(10),
});

/** Statuettes symboliques posées sur les socles (dessinées par le site, une par événement). */
export const ARTEFACTS = [
  "trou-noir",
  "helicoptere",
  "asteroide",
  "base-lunaire",
  "planete-rouge",
  "blocs",
  "medaille",
  "flocon",
  "hologramme",
  "train",
  "voiture",
  "avion",
  "arbre",
  "smartphone",
  "piece",
  "engrenage",
  "cerveau",
  "coeur",
  "bulles",
  "atome",
  "globe",
  "vague",
  "corail",
  "tokamak",
  "goutte",
  "croissant",
  "bouclier",
  "anneaux",
  "hashtag",
  "balance",
  "parchemin",
  "trophee",
] as const;
export const ArtefactSchema = z.enum(ARTEFACTS);
export type Artefact = z.infer<typeof ArtefactSchema>;

const statut = z.enum(["reel", "futur", "corrompu"]);

/** Crédit de l'image (auteur, licence, page d'origine) : affiché sous le cartel. */
export const CreditSchema = z.object({
  auteur: z.string().min(1),
  licence: z.string().min(1),
  source: z.url().optional(),
});
export type Credit = z.infer<typeof CreditSchema>;
const fichierImage = z
  .string()
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*\.(?:png|jpe?g|webp)$/,
    "image attendue : nom-en-kebab-case.png",
  );

export const OeuvreSchema = z.object({
  id: slug,
  salle: SalleIdSchema,
  annee: z.number().int().min(2006).max(2046),
  titre: z.string().min(1),
  /** reel = fait vérifié (2006-2026) · futur = souvenir du futur · corrompu = salle 0, fiction assumée */
  statut,
  auteurs: z.string().min(1),
  /** 3 lignes maximum : réutilisé par curl, le MCP et les cartes */
  resume: z.string().min(1).max(280),
  description: z.string().min(1),
  pourquoi: z.string().min(1),
  quiz: z.array(QuizSchema).default([]),
  /** Questions ouvertes du questionnaire de sortie (réponses gardées par le serveur). */
  questions: z.array(QuestionOuverteSchema).default([]),
  carte: CarteSchema,
  /** Nom du fichier dans apps/web/public/models/. Par défaut : `<id>.glb` */
  modele: z.string().optional(),
  /** Description textuelle du modèle 3D (accessibilité) */
  alt: z.string().min(1),
  /** Faits à faire relire avant le rendu */
  aVerifier: z.boolean().default(false),
  /** Tableau de l'événement : fichier dans apps/web/public/oeuvres/ */
  image: fichierImage.optional(),
  /** Statuette posée sur le socle */
  artefact: ArtefactSchema.optional(),
  credit: CreditSchema.optional(),
});
export type Oeuvre = z.infer<typeof OeuvreSchema>;

/**
 * Format du fichier de contenu de l'équipe (data/salle.json) : une entrée par salle, nommée en
 * clair (« Espace », « Numérique »…), avec ses œuvres. Seuls les champs rédactionnels sont
 * obligatoires ; les autres sont complétés à la lecture (voir `depuisFichierEquipe`).
 */
export const OeuvreEquipeSchema = z.object({
  nom: z.string().min(1),
  "chemin de l'image": fichierImage,
  annee: z.number().int().min(2006).max(2046),
  statut,
  pourquoi: z.string().min(1),
  description: z.string().min(1),
  quiz: z.array(QuizSchema).default([]),
  questions: z.array(QuestionOuverteSchema).default([]),
  auteurs: z.string().min(1).optional(),
  resume: z.string().min(1).max(280).optional(),
  alt: z.string().min(1).optional(),
  artefact: ArtefactSchema.optional(),
  carte: CarteSchema.optional(),
  aVerifier: z.boolean().optional(),
  credit: CreditSchema.optional(),
});
export type OeuvreEquipe = z.infer<typeof OeuvreEquipeSchema>;

export const SalleEquipeSchema = z.object({
  nom: z.string().min(1),
  oeuvres: z.array(OeuvreEquipeSchema),
});
export const FichierEquipeSchema = z.array(SalleEquipeSchema);
