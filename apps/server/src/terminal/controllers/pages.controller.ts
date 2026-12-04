import type { Context, Next } from "hono";
import { creerPalette } from "@mas/core/ascii";
import type { MuseeService } from "../../services/musee.service";
import { veutDuTexte } from "../middlewares/detection-client.middleware";
import type { Contexte, EnvTerminal, OptionsTerminal } from "../models/terminal.model";
import {
  ecranAccueil,
  ecranIntrouvable,
  ecranOeuvre,
  ecranPlan,
  ecranSalle,
} from "../services/ecrans.service";
import { empreinteManette, scriptManette, urlSurePourLeShell } from "../services/manette.service";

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

  const introuvableEnTexte = (c: Context) => c.text(ecranIntrouvable(contexte(c), c.req.path), 404);

  /** Rendu d'une page : `null` signifie « ce contenu n'existe pas ». */
  const page =
    (rendre: (ctx: Contexte, c: Context<EnvTerminal>) => string | null) =>
    async (c: Context<EnvTerminal>, next: Next) => {
      if (!c.var.terminal) return next();
      const texte = rendre(contexte(c), c);
      return texte === null ? introuvableEnTexte(c) : c.text(texte);
    };

  return {
    /** GET / */
    accueil: page((ctx) =>
      ecranAccueil(
        ctx,
        musee.listerSalles(),
        urlSurePourLeShell(ctx.base) ? empreinteManette(ctx.base) : undefined,
      ),
    ),

    /** GET /plan */
    plan: page((ctx) => ecranPlan(ctx, musee.listerSalles())),

    /** GET /salle/:id */
    salle: page((ctx, c) => {
      const salle = musee.trouverSalle(String(c.req.param("id")));
      return salle ? ecranSalle(ctx, salle, musee.oeuvresDeSalle(salle.id)) : null;
    }),

    /** GET /oeuvre/:id */
    oeuvre: page((ctx, c) => {
      const oeuvre = musee.trouverOeuvre(String(c.req.param("id")));
      return oeuvre ? ecranOeuvre(ctx, oeuvre, musee.trouverSalle(oeuvre.salle)) : null;
    }),

    /**
     * GET /manette.sh : le même script pour tous les clients (navigateur compris),
     * pour que chacun puisse le lire et vérifier son empreinte avant de le lancer.
     */
    manette: (c: Context) => {
      const { base } = contexte(c);
      if (!urlSurePourLeShell(base)) return c.text("Adresse du site non prise en charge.\n", 400);
      c.header("Cache-Control", "no-transform");
      return c.text(scriptManette(base));
    },

    /** Toute route inconnue : 404 en texte pour curl, 404 simple sinon. */
    introuvable: (c: Context) =>
      veutDuTexte(c.req.header("user-agent"), c.req.header("accept"))
        ? introuvableEnTexte(c)
        : c.text("404 Not Found", 404),
  };
}

export type PagesController = ReturnType<typeof creerPagesController>;
