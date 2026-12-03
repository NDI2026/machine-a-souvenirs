import type { Dependances } from "../models/dependances.model";
import { PSEUDO_PAR_DEFAUT, type Session } from "../models/session.model";

export interface SessionService {
  creer(pseudo?: string): Session;
  lire(id: string | undefined): Session | undefined;
}

export function creerSessionService({
  sessions,
  genererId,
  maintenant,
}: Pick<Dependances, "sessions" | "genererId" | "maintenant">): SessionService {
  return {
    creer(pseudo) {
      const session: Session = {
        id: genererId(),
        pseudo: pseudo ?? PSEUDO_PAR_DEFAUT,
        creeeLe: maintenant(),
      };
      sessions.set(session.id, session);
      return session;
    },
    lire(id) {
      return id ? sessions.get(id) : undefined;
    },
  };
}
