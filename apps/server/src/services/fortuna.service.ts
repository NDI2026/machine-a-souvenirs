import {
  TransitionInvalide,
  enregistrerReponse,
  entrer,
  etatInitial,
  lancer,
  poserQuestion,
  sortir,
  validerReponse,
  versPublique,
  type ContenuSalle,
  type Croupiere,
  type ErreurReponse,
  type EtatVisite,
  type QuestionDeRetour,
  type QuestionPublique,
  type Verdict,
} from "@mas/core/fortuna";
import type { Session } from "../models/session.model";
import type { MuseeService } from "./musee.service";

export type ResultatReponse =
  | { type: "verdict"; verdict: Verdict }
  | { type: "refus"; erreur: ErreurReponse; message: string }
  | { type: "sans_question" };

/** Opérations du défi All in, partagées par tous les clients (web, curl, MCP). */
export interface FortunaService {
  /** Le serveur a tiré une salle (sans effet si le visiteur est encore dans une salle). */
  noterTirage(session: Session, salleId: string): void;
  /** Entrée dans une salle. `false` si la salle n'existe pas. */
  entrer(session: Session, salleId: string): boolean;
  /** Retour au hall : prépare la question de retour sur la salle quittée (ou rien). */
  sortir(session: Session): Promise<QuestionPublique | null>;
  /** La question de retour en attente, ou rien. */
  question(session: Session): QuestionPublique | null;
  /** Valide la réponse, la fait évaluer et l'inscrit dans l'historique. */
  repondre(session: Session, brut: unknown): Promise<ResultatReponse>;
}

/** Contenu textuel d'une salle, seule source de vérité de Fortuna. */
export function contenuSalle(musee: MuseeService, id: string): ContenuSalle | undefined {
  const salle = musee.trouverSalle(id);
  if (!salle) return undefined;
  return { id: salle.id, nom: salle.nom, oeuvres: musee.oeuvresDeSalle(salle.id) };
}

/** Nombre de questions préparées à l'avance par salle (latence de l'IA masquée). */
export const RESERVE_PAR_SALLE = 2;

/**
 * Réserve de questions par salle : on sert une question préparée à l'avance quand il y en a,
 * et on en prépare une autre en arrière-plan. Sinon, on attend la génération.
 */
export function creerReserveQuestions(croupiere: Croupiere, taille = RESERVE_PAR_SALLE) {
  const reserve = new Map<string, QuestionDeRetour[]>();
  const enCours = new Set<Promise<void>>();

  function remplir(salle: ContenuSalle): Promise<void> {
    const tache = croupiere
      .genererQuestion(salle)
      .then((q) => {
        const liste = reserve.get(salle.id) ?? [];
        if (liste.length < taille) reserve.set(salle.id, [...liste, q]);
      })
      .catch(() => undefined)
      .finally(() => enCours.delete(tache));
    enCours.add(tache);
    return tache;
  }

  return {
    async prendre(salle: ContenuSalle): Promise<QuestionDeRetour> {
      const [premiere, ...reste] = reserve.get(salle.id) ?? [];
      reserve.set(salle.id, reste);
      void remplir(salle);
      return premiere ?? croupiere.genererQuestion(salle);
    },
    /** Attend la fin des préparations en arrière-plan (tests, arrêt propre). */
    async attendre(): Promise<void> {
      await Promise.all([...enCours]);
    },
    taille: (salleId: string) => reserve.get(salleId)?.length ?? 0,
  };
}

export function creerFortunaService(
  croupiere: Croupiere,
  musee: MuseeService,
  maintenant: () => number,
  reserve = creerReserveQuestions(croupiere),
): FortunaService {
  const etat = (session: Session): EtatVisite => session.visite ?? etatInitial();

  /** Applique une transition ; une transition invalide laisse simplement l'état tel quel. */
  function appliquer(session: Session, transition: (e: EtatVisite) => EtatVisite): boolean {
    try {
      session.visite = transition(etat(session));
      return true;
    } catch (erreur) {
      if (erreur instanceof TransitionInvalide || erreur instanceof RangeError) return false;
      throw erreur;
    }
  }

  function publique(q: QuestionDeRetour | null): QuestionPublique | null {
    const salle = q && contenuSalle(musee, q.salleId);
    return q && salle ? versPublique(q, salle) : null;
  }

  return {
    noterTirage(session, salleId) {
      appliquer(session, (e) => lancer(e, salleId));
    },

    entrer(session, salleId) {
      if (!musee.trouverSalle(salleId)) return false;
      appliquer(session, (e) => entrer(e, salleId));
      return true;
    },

    async sortir(session) {
      if (!appliquer(session, sortir)) return publique(etat(session).question);
      const salleId = etat(session).derniereSalleQuittee!;
      const salle = contenuSalle(musee, salleId);
      if (!salle) return null;
      const question = await reserve.prendre(salle);
      // Entre-temps, le visiteur a pu repartir : on ne pose la question que s'il est au hall.
      appliquer(session, (e) => poserQuestion(e, question));
      return publique(etat(session).question);
    },

    question(session) {
      return publique(etat(session).question);
    },

    async repondre(session, brut) {
      const q = etat(session).question;
      const salle = q && contenuSalle(musee, q.salleId);
      if (!q || !salle) return { type: "sans_question" };
      const reponse = validerReponse(brut);
      if (!reponse.ok) return { type: "refus", erreur: reponse.erreur, message: reponse.message };
      const verdict = await croupiere.evaluer(q, salle, reponse.texte);
      appliquer(session, (e) =>
        enregistrerReponse(e, reponse.texte, verdict.verdict, maintenant()),
      );
      return { type: "verdict", verdict };
    },
  };
}
