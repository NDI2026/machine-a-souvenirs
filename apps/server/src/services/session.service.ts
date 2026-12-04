import type { Dependances } from "../models/dependances.model";
import type { PalierEroom } from "@mas/core";
import { DUREE_SESSION_SECONDES, type EtatEroom, type Session } from "../models/session.model";

export interface SessionService {
  creer(): Session;
  lire(id: string | undefined): Session | undefined;
  lireEroom(id: string | undefined): EtatEroom | undefined;
  /**
   * Enregistre le poids mesuré par la page `numero`. Le poids retenu n'est jamais inférieur
   * aux ressources nécessaires à la page (un clic avant la fin d'un téléchargement ne fait pas
   * maigrir la page). La mesure d'une page déjà close, ou d'une autre page, est ignorée.
   */
  mesurerEroom(id: string | undefined, poids: number, numero?: number): EtatEroom | undefined;
  /** Clôt la page ouverte restée sans mesure (sortie sans JavaScript, balise perdue). */
  cloturerPageEroom(id: string | undefined): EtatEroom | undefined;
  /** Note la page servie (palier, poids nécessaire) et renvoie son numéro. */
  ouvrirPageEroom(
    id: string | undefined,
    palier: PalierEroom,
    poidsNecessaire: number,
  ): number | undefined;
}

function enregistrer(session: Session, poids: number): EtatEroom {
  session.pageOuverte = null;
  session.eroom = {
    dernierPoids: poids,
    dernierPalier: session.eroom.dernierPalier,
    poidsTotal: session.eroom.poidsTotal + poids,
    pages: session.eroom.pages + 1,
  };
  return session.eroom;
}

const DUREE_SESSION_MS = DUREE_SESSION_SECONDES * 1000;

/**
 * Sessions en mémoire, bornées : une session expire après 24 h, et au-delà de
 * `sessionsMax` on oublie les plus anciennes plutôt que de saturer la mémoire.
 */
export function creerSessionService({
  sessions,
  genererId,
  maintenant,
  limites,
}: Pick<Dependances, "sessions" | "genererId" | "maintenant" | "limites">): SessionService {
  const expiree = (s: Session) => maintenant() - s.creeeLe >= DUREE_SESSION_MS;

  const faireDeLaPlace = () => {
    for (const [id, s] of sessions) if (expiree(s)) sessions.delete(id);
    // Ordre d'insertion de la Map = de la plus ancienne à la plus récente.
    for (const id of sessions.keys()) {
      if (sessions.size < limites.sessionsMax) break;
      sessions.delete(id);
    }
  };

  return {
    creer() {
      if (sessions.size >= limites.sessionsMax) faireDeLaPlace();
      const session: Session = {
        id: genererId(),
        creeeLe: maintenant(),
        eroom: { dernierPoids: null, dernierPalier: null, poidsTotal: 0, pages: 0 },
      };
      sessions.set(session.id, session);
      return session;
    },
    lire(id) {
      const session = id ? sessions.get(id) : undefined;
      if (!session || !expiree(session)) return session;
      sessions.delete(session.id);
      return undefined;
    },
    lireEroom(id) {
      return this.lire(id)?.eroom;
    },
    mesurerEroom(id, poids, numero) {
      const session = this.lire(id);
      if (!session) return undefined;
      const page = session.pageOuverte;
      if (!page) {
        // Aucune page servie par le serveur (client d'API) : la mesure fait foi.
        // Sinon, la page est déjà close : une seconde mesure ne compte pas.
        return session.pagesServies ? session.eroom : enregistrer(session, poids);
      }
      if (numero !== undefined && numero !== page.numero) return session.eroom;
      return enregistrer(session, Math.max(poids, page.poidsNecessaire));
    },
    cloturerPageEroom(id) {
      const session = this.lire(id);
      if (!session) return undefined;
      const page = session.pageOuverte;
      return page ? enregistrer(session, page.poidsNecessaire) : session.eroom;
    },
    ouvrirPageEroom(id, palier, poidsNecessaire) {
      const session = this.lire(id);
      if (!session) return undefined;
      const numero = (session.pagesServies ?? 0) + 1;
      session.pagesServies = numero;
      session.pageOuverte = { numero, poidsNecessaire };
      session.eroom = { ...session.eroom, dernierPalier: palier };
      return numero;
    },
  };
}
