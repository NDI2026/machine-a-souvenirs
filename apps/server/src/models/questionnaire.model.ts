import { z } from "zod";

/** Nombre de questions posées à la sortie d'une salle. */
export const QUESTIONS_PAR_QUESTIONNAIRE = 3;
/** Longueur maximale d'une réponse libre. */
export const REPONSE_MAX = 300;

/** Question telle que le navigateur la reçoit : sans la réponse attendue. */
export interface QuestionPosee {
  /** `<id de l'œuvre>#<numéro de la question>` */
  id: string;
  question: string;
  oeuvre: { id: string; titre: string };
}

/** Corps de POST /api/salles/:id/questionnaire. */
export const VerificationSchema = z.object({
  reponses: z
    .array(
      z.object({
        id: z.string().min(1).max(100),
        texte: z.string().max(REPONSE_MAX),
      }),
    )
    .min(1)
    .max(QUESTIONS_PAR_QUESTIONNAIRE),
});

/** Résultat d'une question : la bonne réponse n'est donnée que si la réponse est fausse. */
export interface ResultatQuestion {
  id: string;
  question: string;
  juste: boolean;
  bonneReponse?: string;
}
