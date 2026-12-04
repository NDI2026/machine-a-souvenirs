import type { Rng } from "@mas/core";
import type { Oeuvre, QuestionOuverte } from "@mas/content";
import {
  QUESTIONS_PAR_QUESTIONNAIRE,
  VerificationSchema,
  type QuestionPosee,
  type ResultatQuestion,
} from "../models/questionnaire.model";
import { ErreurAzure } from "./azure.client";
import type { Juge, ReponseAJuger } from "./juge-ia.service";
import type { MuseeService } from "./musee.service";

export type ResultatVerification =
  | { type: "ok"; resultats: ResultatQuestion[] }
  | { type: "salle_inconnue" }
  | { type: "invalide"; message: string }
  | { type: "indisponible" };

interface QuestionDeSalle {
  id: string;
  question: QuestionOuverte;
  oeuvre: Oeuvre;
}

/** Toutes les questions ouvertes des œuvres d'une salle, avec leur identifiant. */
function questionsDeSalle(oeuvres: Oeuvre[]): QuestionDeSalle[] {
  return oeuvres.flatMap((oeuvre) =>
    oeuvre.questions.map((question, i) => ({ id: `${oeuvre.id}#${i}`, question, oeuvre })),
  );
}

/** Tire `n` éléments distincts au hasard (Fisher-Yates partiel, avec le RNG du serveur). */
export function tirerSansRemise<T>(elements: readonly T[], n: number, rng: Rng): T[] {
  const copie = [...elements];
  const nombre = Math.min(n, copie.length);
  for (let i = 0; i < nombre; i++) {
    const j = i + rng(copie.length - i);
    [copie[i], copie[j]] = [copie[j]!, copie[i]!];
  }
  return copie.slice(0, nombre);
}

/**
 * Questionnaire de sortie de salle : 3 questions ouvertes tirées au hasard, puis vérification des
 * réponses libres par le juge (Azure). Sans juge, ou s'il échoue : « indisponible ».
 */
export function creerQuestionnaireService(musee: MuseeService, rng: Rng, juge: Juge | undefined) {
  return {
    /**
     * Les questions à poser, sans les réponses ; `undefined` si la salle n'existe pas.
     * Sans juge, aucune question : le visiteur ne répond pas pour rien, il part vers la rotonde.
     */
    tirer(salleId: string): QuestionPosee[] | undefined {
      const salle = musee.trouverSalle(salleId);
      if (!salle) return undefined;
      if (!juge) return [];
      const tirees = tirerSansRemise(
        questionsDeSalle(musee.oeuvresDeSalle(salle.id)),
        QUESTIONS_PAR_QUESTIONNAIRE,
        rng,
      );
      return tirees.map(({ id, question, oeuvre }) => ({
        id,
        question: question.q,
        oeuvre: { id: oeuvre.id, titre: oeuvre.titre },
      }));
    },

    async verifier(salleId: string, brut: unknown): Promise<ResultatVerification> {
      const salle = musee.trouverSalle(salleId);
      if (!salle) return { type: "salle_inconnue" };
      const corps = VerificationSchema.safeParse(brut);
      if (!corps.success) return { type: "invalide", message: "Réponses mal formées" };

      const parId = new Map(questionsDeSalle(musee.oeuvresDeSalle(salle.id)).map((q) => [q.id, q]));
      const vues = new Set<string>();
      const lignes: (QuestionDeSalle & { texte: string })[] = [];
      for (const { id, texte } of corps.data.reponses) {
        const question = parId.get(id);
        if (!question) return { type: "invalide", message: `Question inconnue : ${id}` };
        if (vues.has(id)) return { type: "invalide", message: `Question en double : ${id}` };
        vues.add(id);
        lignes.push({ ...question, texte: texte.trim() });
      }

      // Une réponse vide est fausse : inutile de la faire juger.
      const aJuger: ReponseAJuger[] = lignes
        .filter((l) => l.texte)
        .map((l) => ({
          id: l.id,
          question: l.question.q,
          attendue: l.question.reponse,
          texte: l.texte,
          oeuvre: l.oeuvre,
        }));

      let verdicts = new Map<string, boolean>();
      if (aJuger.length > 0) {
        if (!juge) return { type: "indisponible" };
        try {
          verdicts = await juge.juger(aJuger);
        } catch (erreur) {
          if (!(erreur instanceof ErreurAzure)) throw erreur;
          console.warn(`Questionnaire : vérification impossible (${erreur.message})`);
          return { type: "indisponible" };
        }
      }

      return {
        type: "ok",
        resultats: lignes.map((l) => {
          const juste = verdicts.get(l.id) === true;
          // Bonne réponse seulement après une vraie tentative (jugée par l'IA) : sinon, une suite de
          // réponses vides suffirait à récupérer toutes les réponses d'une salle, sans limite de coût.
          const corriger = !juste && l.texte !== "";
          return {
            id: l.id,
            question: l.question.q,
            juste,
            ...(corriger ? { bonneReponse: l.question.reponse } : {}),
          };
        }),
      };
    },
  };
}

export type QuestionnaireService = ReturnType<typeof creerQuestionnaireService>;
