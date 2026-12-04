import type { Dependances } from "../models/dependances.model";
import { DUREE_SESSION_SECONDES, PSEUDO_PAR_DEFAUT, type Session } from "../models/session.model";

export interface SessionService {
  creer(pseudo?: string): Session;
  lire(id: string | undefined): Session | undefined;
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
    creer(pseudo) {
      if (sessions.size >= limites.sessionsMax) faireDeLaPlace();
      const session: Session = {
        id: genererId(),
        pseudo: pseudo ?? PSEUDO_PAR_DEFAUT,
        creeeLe: maintenant(),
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
  };
}
