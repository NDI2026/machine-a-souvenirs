import type { Context } from "hono";
import type { EnvCorpsJson } from "../middlewares/corps-json.middleware";
import type { QuestionnaireService } from "../services/questionnaire.service";

export function creerQuestionnaireController(questionnaire: QuestionnaireService) {
  return {
    /** GET /api/salles/:id/questionnaire : 3 questions tirées au hasard, sans les réponses. */
    poser: (c: Context) => {
      const questions = questionnaire.tirer(String(c.req.param("id")));
      if (!questions) return c.json({ erreur: "Salle introuvable" }, 404);
      return c.json({ questions });
    },

    /** POST /api/salles/:id/questionnaire : vérifie les réponses libres avec l'IA. */
    verifier: async (c: Context<EnvCorpsJson>) => {
      const resultat = await questionnaire.verifier(String(c.req.param("id")), c.var.corps);
      switch (resultat.type) {
        case "salle_inconnue":
          return c.json({ erreur: "Salle introuvable" }, 404);
        case "invalide":
          return c.json({ erreur: resultat.message }, 400);
        case "indisponible":
          return c.json({ erreur: "Vérification indisponible" }, 503);
        default:
          return c.json({ resultats: resultat.resultats });
      }
    },
  };
}

export type QuestionnaireController = ReturnType<typeof creerQuestionnaireController>;
