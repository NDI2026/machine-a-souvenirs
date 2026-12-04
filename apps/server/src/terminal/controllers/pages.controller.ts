import type { Context, Next } from "hono";
import type { MuseeService } from "../../services/musee.service";
import { veutDuTexte } from "../middlewares/detection-client.middleware";
import type { Contexte, EnvTerminal, OptionsTerminal } from "../models/terminal.model";
import {
  ecranAccueil,
  ecranIntrouvable,
  ecranOeuvre,
  ecranSalle,
} from "../services/ecrans.service";
import { blocQuestion } from "../services/fortuna.service";
import { empreinteManette, scriptManette, urlSurePourLeShell } from "../services/manette.service";
import { questionDe } from "../services/quiz.service";
import { creerLecteurContexte } from "./contexte";

/**
 * Version terminal du musée (défi « curl-moi ça »).
 * Mêmes adresses que le site 3D (/ et /salle/<id>, ?oeuvre=<id>) : chaque action laisse
 * passer les navigateurs (`next()` → front 3D) et répond en texte aux clients en ligne de commande.
 */
export function creerPagesController(musee: MuseeService, options: OptionsTerminal = {}) {
  const contexte = creerLecteurContexte(options.urlPublique);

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

    /**
     * GET /salle/:id, et GET /salle/:id?oeuvre=<id> : la salle ouverte sur une de ses œuvres,
     * avec la question de Fortuna.
     */
    salle: page((ctx, c) => {
      const salle = musee.trouverSalle(String(c.req.param("id")));
      if (!salle) return null;
      const oeuvres = musee.oeuvresDeSalle(salle.id);
      const idOeuvre = c.req.query("oeuvre");
      if (idOeuvre === undefined) return ecranSalle(ctx, salle, oeuvres);
      const oeuvre = oeuvres.find((o) => o.id === idOeuvre);
      if (!oeuvre) return null;
      const question = questionDe(oeuvre);
      const bloc = question ? blocQuestion(ctx, question) : [];
      return ecranOeuvre(ctx, oeuvre, salle, oeuvres, bloc);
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
