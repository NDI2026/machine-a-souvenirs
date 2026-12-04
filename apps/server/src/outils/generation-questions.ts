import { z } from "zod";
import { QuestionOuverteSchema, type OeuvreEquipe, type QuestionOuverte } from "@mas/content";
import type { ClientAzure, FormatJson, Message } from "../services/azure.client";

/**
 * Préparation, AVANT la visite, des questions ouvertes du questionnaire de sortie de salle :
 * l'IA propose des questions et leurs réponses attendues à partir du cartel, l'équipe relit le
 * résultat dans `data/salle.json` (diff git) avant de le commiter.
 * Utilisé par `npm run questions:generer` (scripts/generer-questions.ts), jamais par le serveur.
 */
export const QUESTIONS_PAR_OEUVRE = 3;

/** Ce que l'IA lit d'une œuvre : son cartel, et rien d'autre. */
export type CartelEquipe = Pick<
  OeuvreEquipe,
  "nom" | "annee" | "statut" | "auteurs" | "description" | "pourquoi"
>;

const ETIQUETTES: Record<OeuvreEquipe["statut"], string> = {
  reel: "FAIT RÉEL",
  futur: "SOUVENIR DU FUTUR (fiction)",
  corrompu: "ARCHIVE CORROMPUE (fiction)",
};

export function promptQuestions(o: CartelEquipe): Message[] {
  const systeme = [
    "Tu prépares le questionnaire d'un musée, « Machine à Souvenirs », qui présente des " +
      "réussites de l'Humanité de 2006 à 2046. À la sortie d'une salle, le visiteur répond " +
      "librement, de mémoire, à des questions sur les cartels qu'il vient de lire.",
    `Rédige ${QUESTIONS_PAR_OEUVRE} questions ouvertes en français sur le cartel ci-dessous.`,
    "Règles :",
    "- la réponse se trouve dans le cartel, et UNIQUEMENT dans le cartel : n'utilise pas tes " +
      "propres connaissances (certaines œuvres sont des fictions, leurs faits sont inventés) ;",
    "- une seule bonne réponse possible, courte et précise : un nom, un nombre, une date ou une " +
      "expression de quelques mots (12 mots au plus) ;",
    "- pas de question fermée (oui / non), pas de question à choix, pas de question sur la " +
      "formulation exacte du texte ;",
    "- des questions variées (qui, quoi, combien, quand, comment), compréhensibles sans le cartel " +
      "sous les yeux : nomme l'événement dont il s'agit ;",
    "- `reponse` contient la réponse attendue, telle qu'on l'écrirait sur une fiche de correction.",
  ].join("\n");

  const cartel = [
    `Œuvre [${ETIQUETTES[o.statut]}] : ${o.nom}`,
    `Année : ${o.annee}`,
    o.auteurs ? `Auteurs : ${o.auteurs}` : "",
    `Description : ${o.description}`,
    `Pourquoi c'est une réussite : ${o.pourquoi}`,
  ]
    .filter(Boolean)
    .join("\n");

  return [
    { role: "system", content: systeme },
    { role: "user", content: `<cartel>\n${cartel}\n</cartel>` },
  ];
}

export const FORMAT_QUESTIONS: FormatJson = {
  nom: "questions_oeuvre",
  schema: {
    type: "object",
    properties: {
      questions: {
        type: "array",
        items: {
          type: "object",
          properties: { q: { type: "string" }, reponse: { type: "string" } },
          required: ["q", "reponse"],
          additionalProperties: false,
        },
      },
    },
    required: ["questions"],
    additionalProperties: false,
  },
};

export const SortieQuestionsSchema = z.object({
  questions: z.array(QuestionOuverteSchema).min(1),
});

/** Demande les questions d'une œuvre ; au plus `QUESTIONS_PAR_OEUVRE`, sans doublon. */
export async function genererQuestions(
  client: ClientAzure,
  oeuvre: CartelEquipe,
): Promise<QuestionOuverte[]> {
  const { questions } = await client.json(
    promptQuestions(oeuvre),
    FORMAT_QUESTIONS,
    SortieQuestionsSchema,
  );
  const vues = new Set<string>();
  return questions
    .filter(({ q }) => {
      const cle = q.toLowerCase();
      if (vues.has(cle)) return false;
      vues.add(cle);
      return true;
    })
    .slice(0, QUESTIONS_PAR_OEUVRE);
}

/** Une œuvre du fichier de l'équipe, telle qu'on la modifie en place (les autres champs sont gardés). */
export interface OeuvreBrute extends CartelEquipe {
  questions?: QuestionOuverte[];
  [champ: string]: unknown;
}

export interface SalleBrute {
  nom: string;
  oeuvres: OeuvreBrute[];
  [champ: string]: unknown;
}

/** Œuvres sans questions, éventuellement limitées à une salle (nom insensible à la casse). */
export function oeuvresATraiter(fichier: SalleBrute[], salle?: string): OeuvreBrute[] {
  const filtre = salle?.trim().toLowerCase();
  return fichier
    .filter((s) => !filtre || s.nom.toLowerCase() === filtre)
    .flatMap((s) => s.oeuvres)
    .filter((o) => !o.questions?.length);
}
