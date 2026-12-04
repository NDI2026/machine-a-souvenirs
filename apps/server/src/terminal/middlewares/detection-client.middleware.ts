import { createMiddleware } from "hono/factory";
import type { EnvTerminal } from "../models/terminal.model";

/**
 * Détection des clients en ligne de commande (défi « curl-moi ça »).
 * Port en Hono du middleware Express écrit dans le dépôt cURL_me :
 * mêmes règles, appliquées uniquement aux routes de pages déclarées.
 */

/** Regex simple et ancrée : pas de risque de ReDoS. */
const CLI_USER_AGENT = /^(curl|wget|httpie|xh)\//i;

/**
 * Vrai si le client est un outil en ligne de commande qui ne réclame pas explicitement du HTML.
 * `curl` envoie `Accept: *\/*` : il reçoit la version texte. `curl -H "Accept: text/html"` reçoit le site.
 */
export function veutDuTexte(userAgent = "", accept = ""): boolean {
  if (!CLI_USER_AGENT.test(userAgent)) return false;
  return accept.includes("text/plain") || !accept.includes("text/html");
}

/**
 * À placer sur chaque route de page : indique au cache que la réponse dépend du client,
 * puis expose `c.var.terminal`. Les routes /api et les fichiers statiques n'en ont pas besoin.
 */
export const detectionTerminal = createMiddleware<EnvTerminal>(async (c, next) => {
  c.header("Vary", "User-Agent", { append: true });
  c.header("Vary", "Accept", { append: true });
  c.set("terminal", veutDuTexte(c.req.header("user-agent"), c.req.header("accept")));
  await next();
});
