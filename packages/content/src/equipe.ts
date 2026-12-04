import { z } from "zod";
import {
  FichierEquipeSchema,
  SalleIdSchema,
  type Oeuvre,
  type OeuvreEquipe,
  type SalleId,
} from "./schema";

/** « Numérique », « Société », « Zero »… → identifiant de salle (sans accents, en minuscules). */
export function idSalle(nom: string): SalleId | null {
  const normalise = nom.normalize("NFD").replaceAll(/[̀-ͯ]/g, "").trim().toLowerCase();
  const resultat = SalleIdSchema.safeParse(normalise);
  return resultat.success ? resultat.data : null;
}

/** Première phrase de la description, coupée proprement à 280 caractères au plus. */
export function resumeDe(description: string): string {
  const phrase = /^.+?[.!?…](?=\s|$)/.exec(description)?.[0] ?? description;
  if (phrase.length <= 280) return phrase;
  // coupe au dernier espace, pour ne pas laisser de mot tronqué
  const coupe = phrase.slice(0, 279);
  const espace = coupe.lastIndexOf(" ");
  return `${(espace > 0 ? coupe.slice(0, espace) : coupe).trimEnd()}…`;
}

const CARTE_PAR_DEFAUT: Oeuvre["carte"] = { rarete: "rare", impact: 5, audace: 5, eco: 5 };

/** Œuvre du fichier de l'équipe → œuvre du site (champs manquants complétés). */
export function versOeuvre(o: OeuvreEquipe, salle: SalleId): Oeuvre {
  const image = o["chemin de l'image"];
  return {
    id: image.replace(/\.[a-z]+$/, ""),
    salle,
    annee: o.annee,
    titre: o.nom,
    statut: o.statut,
    auteurs: o.auteurs ?? "Équipe du musée",
    resume: o.resume ?? resumeDe(o.description),
    description: o.description,
    pourquoi: o.pourquoi,
    quiz: o.quiz,
    questions: o.questions,
    carte: o.carte ?? CARTE_PAR_DEFAUT,
    alt: o.alt ?? o.nom,
    aVerifier: o.aVerifier ?? false,
    image,
    artefact: o.artefact,
    credit: o.credit,
  };
}

/**
 * Lit le fichier de contenu de l'équipe (data/salle.json).
 * Lève une erreur lisible (salle, œuvre, champ) si quelque chose ne va pas.
 */
export function depuisFichierEquipe(contenu: unknown): Oeuvre[] {
  const resultat = FichierEquipeSchema.safeParse(contenu);
  if (!resultat.success) {
    const details = resultat.error.issues
      .map((i) => `  - [${i.path.join(".")}] ${i.message}`)
      .join("\n");
    throw new Error(`Contenu invalide dans data/salle.json :\n${details}`);
  }
  return resultat.data.flatMap((salle) => {
    const id = idSalle(salle.nom);
    if (!id) {
      throw new Error(
        `data/salle.json : salle « ${salle.nom} » inconnue (attendu : ${SalleIdSchema.options.join(", ")})`,
      );
    }
    return salle.oeuvres.map((o) => versOeuvre(o, id));
  });
}

export type FichierEquipe = z.input<typeof FichierEquipeSchema>;
