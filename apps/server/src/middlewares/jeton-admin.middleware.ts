import { createHash, timingSafeEqual } from "node:crypto";
import { createMiddleware } from "hono/factory";

/** Empreinte de taille fixe : la comparaison ne dépend ni de la longueur ni du contenu. */
const empreinte = (texte: string) => createHash("sha256").update(texte).digest();

/**
 * Protège les écritures du catalogue : en-tête `Authorization: Bearer <ADMIN_TOKEN>`.
 * Sans jeton configuré, toute écriture est refusée (le musée en ligne reste en lecture seule).
 */
export function creerJetonAdmin(jeton: string | undefined) {
  const attendu = jeton?.trim() ? empreinte(jeton.trim()) : undefined;

  return createMiddleware(async (c, next) => {
    if (!attendu) return c.json({ erreur: "Écriture désactivée : ADMIN_TOKEN absent" }, 403);
    const entete = c.req.header("authorization") ?? "";
    const recu = entete.startsWith("Bearer ") ? entete.slice(7).trim() : "";
    if (!recu || !timingSafeEqual(empreinte(recu), attendu)) {
      c.header("WWW-Authenticate", 'Bearer realm="catalogue"');
      return c.json({ erreur: "Jeton d'administration manquant ou invalide" }, 401);
    }
    await next();
  });
}
