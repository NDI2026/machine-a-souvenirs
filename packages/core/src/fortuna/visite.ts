import type { QuestionDeRetour } from "./contenu";
import type { Niveau } from "./schemas";

/**
 * Suivi de visite du défi All in : HALL → ROULETTE → SALLE → HALL.
 * Logique pure : chaque transition renvoie un nouvel état, ou lève `TransitionInvalide`.
 *
 * Décisions :
 * - la question de retour est **non bloquante** : on peut relancer la roulette sans répondre,
 *   la question reste alors en attente jusqu'à la prochaine sortie de salle, qui la remplace ;
 * - on peut répondre **autant de fois** qu'on veut : l'historique garde les réponses, sans score.
 */
export type Lieu =
  | { type: "hall" }
  | { type: "roulette"; salleTiree: string }
  | { type: "salle"; salleId: string };

export interface EntreeHistorique {
  salleId: string;
  reponse: string;
  verdict: Niveau;
  le: number;
}

export interface EtatVisite {
  lieu: Lieu;
  derniereSalleQuittee: string | null;
  question: QuestionDeRetour | null;
  historique: EntreeHistorique[];
}

/** Historique borné : la mémoire d'une session reste petite. */
export const HISTORIQUE_MAX = 20;

export class TransitionInvalide extends Error {
  constructor(
    readonly action: string,
    readonly depuis: Lieu["type"],
  ) {
    super(`Transition « ${action} » impossible depuis ${depuis.toUpperCase()}`);
    this.name = "TransitionInvalide";
  }
}

export function etatInitial(): EtatVisite {
  return { lieu: { type: "hall" }, derniereSalleQuittee: null, question: null, historique: [] };
}

/** Le serveur a tiré une salle : la roue tourne. Possible depuis le hall, ou pour relancer. */
export function lancer(etat: EtatVisite, salleTiree: string): EtatVisite {
  if (etat.lieu.type === "salle") throw new TransitionInvalide("lancer", "salle");
  return { ...etat, lieu: { type: "roulette", salleTiree } };
}

/**
 * Entrée dans une salle : après un tirage, par une porte (accès direct, sans hasard)
 * ou d'une salle à l'autre. Jamais bloquée.
 */
export function entrer(etat: EtatVisite, salleId: string): EtatVisite {
  return { ...etat, lieu: { type: "salle", salleId } };
}

/** Retour au hall depuis une salle : c'est elle qui fera l'objet de la question de retour. */
export function sortir(etat: EtatVisite): EtatVisite {
  if (etat.lieu.type !== "salle") throw new TransitionInvalide("sortir", etat.lieu.type);
  return { ...etat, lieu: { type: "hall" }, derniereSalleQuittee: etat.lieu.salleId };
}

/** Met en attente la question de retour sur la dernière salle quittée (remplace l'ancienne). */
export function poserQuestion(etat: EtatVisite, question: QuestionDeRetour): EtatVisite {
  if (etat.lieu.type !== "hall") throw new TransitionInvalide("poser la question", etat.lieu.type);
  if (question.salleId !== etat.derniereSalleQuittee) {
    throw new RangeError("La question doit porter sur la dernière salle quittée");
  }
  return { ...etat, question };
}

/**
 * Enregistre une réponse évaluée. La question reste en attente : le visiteur peut réessayer.
 * Aucun score, aucun compteur d'échecs : seulement l'historique, borné.
 */
export function enregistrerReponse(
  etat: EtatVisite,
  reponse: string,
  verdict: Niveau,
  le: number,
): EtatVisite {
  if (!etat.question) throw new RangeError("Aucune question en attente");
  const entree: EntreeHistorique = { salleId: etat.question.salleId, reponse, verdict, le };
  return { ...etat, historique: [...etat.historique, entree].slice(-HISTORIQUE_MAX) };
}
