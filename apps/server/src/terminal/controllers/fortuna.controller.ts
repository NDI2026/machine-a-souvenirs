import { randomInt } from "node:crypto";
import type { Context, Next } from "hono";
import { creerCryptoRng } from "@mas/core";
import type { MuseeService } from "../../services/musee.service";
import type { EnvTerminal, OptionsTerminal } from "../models/terminal.model";
import { preparerLancer } from "../services/animation-roulette.service";
import { ecranResultat } from "../services/ecrans-roulette.service";
import { assembler, ecranIntrouvable } from "../services/ecrans.service";
import {
  banniereRoulette,
  blocVerdict,
  ecranMauvaiseReponse,
  ecranReponseIllisible,
  ETAPES_CONTROLE,
  imageControle,
  ligneRedirection,
} from "../services/fortuna.service";
import { questionDe, verifier } from "../services/quiz.service";
import { creerLecteurContexte } from "./contexte";
import { redessiner } from "./flux";
import { creerAnimateur, lancerEtRediriger, type Animateur } from "./roulette.controller";

/** Rythme du contrôle de la réponse et du compte à rebours (≈ 0,9 s à eux deux). */
export const PAS_CONTROLE_MS = 120;
export const PAS_REDIRECTION_MS = 150;

/**
 * Avec le contrôle et le compte à rebours avant elle, la roulette est coupée plus tard
 * que seule : tout tient en moins de 8 s (le jury coupe à 10 s).
 */
export const COUPURE_FORTUNA_MS = 7600;

/**
 * Fortuna, la croupière : POST /salle/<id> (oeuvre=…, reponse=b, question=2 facultatif).
 * Même adresse que la salle sur le site. Réponse juste : la roulette se lance et le portail
 * ouvre la salle tirée ; fausse : la bonne réponse, et une nouvelle chance.
 */
export function creerFortunaController(
  musee: MuseeService,
  options: OptionsTerminal = {},
  animateur: Animateur = creerAnimateur(options),
) {
  const contexte = creerLecteurContexte(options.urlPublique);
  const rng = options.rng ?? creerCryptoRng(randomInt);

  return {
    repondre: async (c: Context<EnvTerminal>, next: Next) => {
      if (!c.var.terminal) return next();
      const ctx = contexte(c);
      const salle = musee.trouverSalle(String(c.req.param("id")));
      if (!salle) return c.text(ecranIntrouvable(ctx, c.req.path), 404);

      // Champs du formulaire, ou à défaut de l'URL (/salle/espace?oeuvre=…).
      const corps = await c.req.parseBody();
      const champ = (nom: string): string | undefined => {
        const valeur = corps[nom];
        return typeof valeur === "string" ? valeur : c.req.query(nom);
      };

      const oeuvre = musee.oeuvresDeSalle(salle.id).find((o) => o.id === champ("oeuvre"));
      if (!oeuvre) return c.text(ecranReponseIllisible(ctx, salle, null), 400);
      const question = questionDe(oeuvre, Number(champ("question") ?? 1));
      if (!question) return c.text(ecranReponseIllisible(ctx, salle, questionDe(oeuvre)), 400);
      const verdict = verifier(question, champ("reponse") ?? "");
      if (!verdict) return c.text(ecranReponseIllisible(ctx, salle, question), 400);

      // Trop d'animations en cours : le verdict, et le résultat de la roulette, sans animation.
      if (!animateur.disponible()) {
        const verdictFixe = assembler(blocVerdict(ctx, verdict));
        return c.text(
          verdict.juste
            ? verdictFixe + ecranResultat(ctx, preparerLancer(rng), {}, musee.listerSalles())
            : verdictFixe + ecranMauvaiseReponse(ctx, verdict, salle),
        );
      }

      const debut = animateur.maintenant();
      return animateur.diffuser(c, async (d) => {
        let avant: string[] | undefined;
        for (const [etape] of ETAPES_CONTROLE.entries()) {
          if (d.interrompu()) return;
          const image = imageControle(ctx, question, verdict.choisie, etape);
          await d.ecrire(redessiner(avant, image));
          avant = image;
          await d.dormir(PAS_CONTROLE_MS);
        }
        await d.ecrire(assembler(blocVerdict(ctx, verdict)));
        if (!verdict.juste) {
          await d.ecrire(ecranMauvaiseReponse(ctx, verdict, salle));
          return;
        }

        await d.ecrire(assembler(banniereRoulette(ctx)));
        await d.ecrire("\n");
        let compte: string[] | undefined;
        for (const reste of [3, 2, 1]) {
          if (d.interrompu()) return;
          const image = [ligneRedirection(ctx, reste)];
          await d.ecrire(redessiner(compte, image));
          compte = image;
          await d.dormir(PAS_REDIRECTION_MS);
        }
        await d.ecrire("\n");
        await lancerEtRediriger(d, ctx, musee, preparerLancer(rng), {}, debut + COUPURE_FORTUNA_MS);
      });
    },
  };
}

export type FortunaController = ReturnType<typeof creerFortunaController>;
