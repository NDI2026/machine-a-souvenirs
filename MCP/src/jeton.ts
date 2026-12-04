import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/** Ce qu'un jeton de Fortuna désigne : une question précise d'une œuvre. */
export interface ContenuJeton {
  oeuvre: string;
  /** Index de la question dans le quiz de l'œuvre (0, 1, 2…). */
  question: number;
}

interface Charge extends ContenuJeton {
  expire: number;
  nonce: string;
}

export const DUREE_JETON_MS = 10 * 60 * 1000;
const JETONS_RETENUS_MAX = 10_000;

export type LectureJeton =
  | { ok: true; contenu: ContenuJeton; consommer: () => void }
  | { ok: false; raison: "illisible" | "expire" | "deja_utilise" };

/**
 * Jetons signés (HMAC-SHA256) : l'IA ne voit jamais la bonne réponse, seulement un jeton
 * qui désigne la question. Il expire après 10 minutes et ne sert qu'une fois.
 */
export function creerJetons(secret: string, maintenant: () => number) {
  const utilises = new Map<string, number>();
  const signer = (corps: string) => createHmac("sha256", secret).update(corps).digest("base64url");

  const oublierLesExpires = () => {
    const t = maintenant();
    for (const [nonce, expire] of utilises) if (expire <= t) utilises.delete(nonce);
    // Au-delà, on oublie les plus anciens : la mémoire du serveur reste bornée.
    for (const nonce of utilises.keys()) {
      if (utilises.size < JETONS_RETENUS_MAX) break;
      utilises.delete(nonce);
    }
  };

  return {
    emettre(contenu: ContenuJeton): string {
      const charge: Charge = {
        ...contenu,
        expire: maintenant() + DUREE_JETON_MS,
        nonce: randomBytes(9).toString("base64url"),
      };
      const corps = Buffer.from(JSON.stringify(charge)).toString("base64url");
      return `${corps}.${signer(corps)}`;
    },

    lire(jeton: string): LectureJeton {
      const [corps, signature, ...reste] = jeton.trim().split(".");
      if (!corps || !signature || reste.length > 0) return { ok: false, raison: "illisible" };
      const attendue = Buffer.from(signer(corps));
      const recue = Buffer.from(signature);
      if (attendue.length !== recue.length || !timingSafeEqual(attendue, recue)) {
        return { ok: false, raison: "illisible" };
      }
      let charge: Charge;
      try {
        charge = JSON.parse(Buffer.from(corps, "base64url").toString("utf8")) as Charge;
      } catch {
        return { ok: false, raison: "illisible" };
      }
      if (charge.expire <= maintenant()) return { ok: false, raison: "expire" };
      if (utilises.has(charge.nonce)) return { ok: false, raison: "deja_utilise" };
      return {
        ok: true,
        contenu: { oeuvre: charge.oeuvre, question: charge.question },
        consommer: () => {
          oublierLesExpires();
          utilises.set(charge.nonce, charge.expire);
        },
      };
    },
  };
}

export type Jetons = ReturnType<typeof creerJetons>;

/** Fenêtre glissante : au plus `max` lancers par minute. */
export function creerLimiteur(max: number, maintenant: () => number) {
  let instants: number[] = [];
  return () => {
    const t = maintenant();
    instants = instants.filter((i) => t - i < 60_000);
    if (instants.length >= max) return false;
    instants.push(t);
    return true;
  };
}
