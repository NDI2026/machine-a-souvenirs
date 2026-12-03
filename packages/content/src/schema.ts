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

export const CarteSchema = z.object({
  rarete: z.enum(["commune", "rare", "epique", "legendaire"]),
  impact: z.number().int().min(0).max(10),
  audace: z.number().int().min(0).max(10),
  eco: z.number().int().min(0).max(10),
});

export const OeuvreSchema = z.object({
  id: slug,
  salle: SalleIdSchema,
  annee: z.number().int().min(2006).max(2046),
  titre: z.string().min(1),
  /** reel = fait vérifié (2006-2026) · futur = souvenir du futur · corrompu = salle 0, fiction assumée */
  statut: z.enum(["reel", "futur", "corrompu"]),
  auteurs: z.string().min(1),
  /** 3 lignes maximum : réutilisé par curl, le MCP et les cartes */
  resume: z.string().min(1).max(280),
  description: z.string().min(1),
  pourquoi: z.string().min(1),
  quiz: z.array(QuizSchema).default([]),
  carte: CarteSchema,
  /** Nom du fichier dans apps/web/public/models/. Par défaut : `<id>.glb` */
  modele: z.string().optional(),
  /** Description textuelle du modèle 3D (accessibilité) */
  alt: z.string().min(1),
  /** Faits à faire relire avant le rendu */
  aVerifier: z.boolean().default(false),
});
export type Oeuvre = z.infer<typeof OeuvreSchema>;
