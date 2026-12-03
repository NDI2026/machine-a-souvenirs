import { createMiddleware } from "hono/factory";

export interface EnvCorpsJson {
  Variables: { corps: unknown };
}

/**
 * Lit le corps JSON de la requête et l'expose dans `c.var.corps`.
 * Corps vide → `{}` (tous les champs sont optionnels). JSON mal formé → 400 tout de suite.
 */
export const corpsJson = createMiddleware<EnvCorpsJson>(async (c, next) => {
  const texte = await c.req.text();
  let corps: unknown = {};
  if (texte) {
    try {
      corps = JSON.parse(texte);
    } catch {
      return c.json({ erreur: "JSON invalide" }, 400);
    }
  }
  c.set("corps", corps);
  await next();
});
