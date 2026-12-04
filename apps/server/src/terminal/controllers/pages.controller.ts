import type { Context, Next } from "hono";
import type { Oeuvre, Salle } from "@mas/content";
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
import { normaliserTexte, questionDe } from "../services/quiz.service";
import { creerLecteurContexte } from "./contexte";

/**
 * Version terminal du musée (défi « curl-moi ça »).
 * Mêmes adresses que le site 3D (/ et /salle/<id>, ?oeuvre=<id>) : chaque action laisse
 * passer les navigateurs (`next()` → front 3D) et répond en texte aux clients en ligne de commande.
 */
export function creerPagesController(musee: MuseeService, options: OptionsTerminal = {}) {
  const contexte = creerLecteurContexte(options.urlPublique);

  const introuvableEnTexte = (c: Context) => c.text(ecranIntrouvable(contexte(c), c.req.path), 404);

  /** Une page, ou l'adresse canonique vers laquelle rediriger (`curl -L` la suit). */
  type Rendu = string | null | { redirection: string };

  /** Rendu d'une page : `null` signifie « ce contenu n'existe pas ». */
  const page =
    (rendre: (ctx: Contexte, c: Context<EnvTerminal>) => Rendu) =>
    async (c: Context<EnvTerminal>, next: Next) => {
      if (!c.var.terminal) return next();
      const rendu = rendre(contexte(c), c);
      if (rendu === null) return introuvableEnTexte(c);
      if (typeof rendu === "object") return c.redirect(rendu.redirection, 301);
      return c.text(rendu);
    };

  /** « Espace », « planète », « Numérique & IA » → la salle, sans accents ni majuscules. */
  const salleApprochee = (brut: string): Salle | undefined => {
    const cible = normaliserTexte(brut);
    return musee
      .listerSalles()
      .find((s) => normaliserTexte(s.id) === cible || normaliserTexte(s.nom) === cible);
  };

  /** Une œuvre par son id exact, ou par un id ou un titre approché, dans toutes les salles. */
  const oeuvreApprochee = (brut: string, salle: Salle): Oeuvre | undefined => {
    const cible = normaliserTexte(brut);
    const toutes = [
      ...musee.oeuvresDeSalle(salle.id),
      ...musee.listerSalles().flatMap((s) => (s.id === salle.id ? [] : musee.oeuvresDeSalle(s.id))),
    ];
    return (
      toutes.find((o) => o.id === brut) ??
      toutes.find((o) => normaliserTexte(o.id) === cible || normaliserTexte(o.titre) === cible)
    );
  };

  /** L'URL demandée, sur la salle et l'œuvre canoniques (les autres paramètres sont gardés). */
  const adresseCanonique = (c: Context, salle: Salle, oeuvre?: Oeuvre) => {
    const url = new URL(c.req.url);
    if (oeuvre) url.searchParams.set("oeuvre", oeuvre.id);
    const requete = url.searchParams.toString().replace(/=(?=&|$)/g, "");
    return { redirection: `/salle/${salle.id}${requete ? `?${requete}` : ""}` };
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
     * avec la question de Fortuna. Une adresse approchée (/salle/Planète, ?oeuvre=metoo
     * demandée dans une autre salle) redirige (301) vers l'adresse exacte.
     */
    salle: page((ctx, c) => {
      const brut = String(c.req.param("id"));
      const salle = musee.trouverSalle(brut);
      if (!salle) {
        const approchee = salleApprochee(brut);
        return approchee ? adresseCanonique(c, approchee) : null;
      }
      const oeuvres = musee.oeuvresDeSalle(salle.id);
      const idOeuvre = c.req.query("oeuvre");
      if (idOeuvre === undefined) return ecranSalle(ctx, salle, oeuvres);
      const oeuvre = oeuvres.find((o) => o.id === idOeuvre);
      if (!oeuvre) {
        const approchee = oeuvreApprochee(idOeuvre, salle);
        if (!approchee) return null;
        const sienne = musee.trouverSalle(approchee.salle) ?? salle;
        return adresseCanonique(c, sienne, approchee);
      }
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
