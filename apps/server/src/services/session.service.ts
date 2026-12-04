import type { Dependances } from "../models/dependances.model";
import type { PalierEroom } from "@mas/core";
import { DUREE_SESSION_SECONDES, type EtatEroom, type Session } from "../models/session.model";

export interface SessionService {
  creer(): Session;
  lire(id: string | undefined): Session | undefined;
  lireEroom(id: string | undefined): EtatEroom | undefined;
  mesurerEroom(id: string | undefined, poids: number): EtatEroom | undefined;
  definirPalierEroom(id: string | undefined, palier: PalierEroom): EtatEroom | undefined;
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
    mesurerEroom(id, poids) {
      const session = this.lire(id);
      if (!session) return undefined;
      session.eroom = {
        dernierPoids: poids,
        dernierPalier: session.eroom.dernierPalier,
        poidsTotal: session.eroom.poidsTotal + poids,
        pages: session.eroom.pages + 1,
      };
      return session.eroom;
    },
    definirPalierEroom(id, palier) {
      const session = this.lire(id);
      if (!session) return undefined;
      session.eroom = { ...session.eroom, dernierPalier: palier };
      return session.eroom;
    },
  };
}
