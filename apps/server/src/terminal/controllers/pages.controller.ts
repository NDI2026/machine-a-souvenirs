import type { Context, Next } from "hono";
import { creerPalette } from "@mas/core/ascii";
import type { MuseeService } from "../../services/musee.service";
import type { Contexte, EnvTerminal, OptionsTerminal } from "../models/terminal.model";
import { ecranAccueil } from "../services/ecrans.service";

/** Retire les « / » finaux (sans regex, pour éviter tout retour arrière coûteux). */
function sansBarreFinale(url: string): string {
  let fin = url.length;
  while (fin > 0 && url[fin - 1] === "/") fin--;
  return url.slice(0, fin);
}

/**
 * Version terminal du musée (défi « curl-moi ça »).
 * Chaque action de page laisse passer les navigateurs (`next()` → front 3D)
 * et répond en texte aux clients en ligne de commande.
 */
export function creerPagesController(musee: MuseeService, options: OptionsTerminal = {}) {
  const contexte = (c: Context): Contexte => {
    const url = new URL(c.req.url);
    return {
      // Une variable PUBLIC_URL vide compte comme absente.
      base: sansBarreFinale(options.urlPublique?.trim() ? options.urlPublique : url.origin),
      palette: creerPalette(!url.searchParams.has("nocolor")),
    };
  };

  const page =
    (rendre: (ctx: Contexte) => string) => async (c: Context<EnvTerminal>, next: Next) => {
      if (!c.var.terminal) return next();
      return c.text(rendre(contexte(c)));
    };

  return {
    /** GET / */
    accueil: page((ctx) => ecranAccueil(ctx, musee.listerSalles())),
  };
}

export type PagesController = ReturnType<typeof creerPagesController>;
