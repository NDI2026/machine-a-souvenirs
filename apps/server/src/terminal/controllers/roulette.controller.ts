import { randomInt } from "node:crypto";
import type { Context, Next } from "hono";
import { stream } from "hono/streaming";
import { creerCryptoRng } from "@mas/core";
import type { MuseeService } from "../../services/musee.service";
import {
  LIMITES_ROULETTE_PAR_DEFAUT,
  PariSchema,
  type Contexte,
  type EnvTerminal,
  type OptionsTerminal,
} from "../models/terminal.model";
import { preparerLancer, type Lancer } from "../services/animation-roulette.service";
import {
  ecranResultat,
  lignesResultat,
  nomSalleRoue,
  type Pari,
} from "../services/ecrans-roulette.service";
import {
  assembler,
  ecranSalle,
  etMaintenant,
  paragraphe,
  titreSection,
} from "../services/ecrans.service";
import { creerLecteurContexte } from "./contexte";
import {
  CACHER_CURSEUR,
  diffuserLancer,
  MONTRER_CURSEUR,
  ouvrirPortail,
  preparerFlux,
  type Diffusion,
} from "./flux";

export { transitionImage } from "./flux";

/** Au-delà, l'animation s'arrête net et le résultat s'affiche (le jury coupe à 10 s). */
export const COUPURE_MS = 7000;

/** Horloge, attente et compteur d'animations, partagés par la roulette et Fortuna. */
export function creerAnimateur(options: OptionsTerminal) {
  const maintenant = options.maintenant ?? Date.now;
  const dormir =
    options.dormir ?? ((ms: number) => new Promise<void>((fin) => setTimeout(fin, ms)));
  const limites = options.limitesRoulette ?? LIMITES_ROULETTE_PAR_DEFAUT;
  let enCours = 0;

  return {
    maintenant,
    /** Vrai s'il reste de la place pour une animation de plus. */
    disponible: () => enCours < limites.animationsSimultanees,

    /** Diffuse une animation : curseur caché pendant, réaffiché à la fin, compteur tenu. */
    diffuser: (c: Context, animer: (d: Diffusion) => Promise<void>) => {
      preparerFlux(c);
      enCours++;
      return stream(c, async (flux) => {
        let interrompu = false;
        flux.onAbort(() => {
          interrompu = true;
        });
        const d: Diffusion = {
          ecrire: (texte) => flux.write(texte),
          dormir,
          maintenant,
          interrompu: () => interrompu,
        };
        try {
          await flux.write(CACHER_CURSEUR);
          await animer(d);
        } finally {
          enCours--;
          if (!interrompu) await flux.write(MONTRER_CURSEUR);
        }
      });
    },
  };
}

export type Animateur = ReturnType<typeof creerAnimateur>;

/**
 * La roulette lancée puis la redirection : résultat, portail, et la salle tirée.
 * Utilisée par /?roulette et par une bonne réponse à Fortuna.
 */
export async function lancerEtRediriger(
  d: Diffusion,
  ctx: Contexte,
  musee: MuseeService,
  lancer: Lancer,
  pari: Pari,
  limite: number,
): Promise<void> {
  if (!(await diffuserLancer(d, ctx, lancer, limite))) return;
  const salles = musee.listerSalles();
  await d.ecrire(assembler(lignesResultat(ctx, lancer, pari, salles)));
  const salle = musee.trouverSalle(lancer.salle);
  const page = salle ? ecranSalle(ctx, salle, musee.oeuvresDeSalle(salle.id)) : null;
  await ouvrirPortail(d, ctx, salle, nomSalleRoue(lancer.salle, salles), page);
}

/**
 * Roulette du terminal, sur l'adresse du hall (/) comme dans le musée 3D :
 * GET /?roulette[=salle] l'anime puis ouvre la salle tirée,
 * POST / (formulaire pari=…) donne le tirage tout de suite.
 */
export function creerRouletteTerminalController(
  musee: MuseeService,
  options: OptionsTerminal = {},
  animateur: Animateur = creerAnimateur(options),
) {
  const contexte = creerLecteurContexte(options.urlPublique);
  const rng = options.rng ?? creerCryptoRng(randomInt);

  const pariInvalide = (c: Context, ctx: Contexte) =>
    c.text(
      assembler([
        ...titreSection(ctx, "PARI INVALIDE"),
        ...paragraphe(
          "pari : planete, espace, mobilite, numerique, societe, loisirs ou zero. " +
            "pseudo : 24 caractères au plus (lettres, chiffres, espace, _ et -).",
        ),
        ...etMaintenant(ctx, [["/", "les commandes, dans la rotonde"]]),
      ]),
      400,
    );

  const lirePari = (brut: Record<string, unknown>): Pari | null => {
    const lu = PariSchema.safeParse({
      pari: typeof brut.pari === "string" ? brut.pari.trim().toLowerCase() : undefined,
      pseudo: typeof brut.pseudo === "string" ? brut.pseudo : undefined,
    });
    return lu.success ? { salle: lu.data.pari, pseudo: lu.data.pseudo } : null;
  };

  return {
    /** POST / : tirage immédiat, roue figée sur le résultat (lisible dans une copie). */
    tirage: async (c: Context<EnvTerminal>, next: Next) => {
      if (!c.var.terminal) return next();
      const ctx = contexte(c);
      const pari = lirePari(await c.req.parseBody());
      if (!pari) return pariInvalide(c, ctx);
      return c.text(ecranResultat(ctx, preparerLancer(rng), pari, musee.listerSalles()));
    },

    /** GET /?roulette : la bille lancée image par image (≈ 6 s), puis le portail vers la salle. */
    animation: async (c: Context<EnvTerminal>, next: Next) => {
      if (!c.var.terminal) return next();
      const ctx = contexte(c);
      // Pari en valeur du paramètre : /?roulette=espace (et &pseudo=moi pour signer).
      const pari = lirePari({
        pari: c.req.query("roulette") || undefined,
        pseudo: c.req.query("pseudo"),
      });
      if (!pari) return pariInvalide(c, ctx);
      const lancer = preparerLancer(rng);

      // Trop d'animations en cours : le résultat fixe, tout de suite.
      if (!animateur.disponible()) {
        return c.text(ecranResultat(ctx, lancer, pari, musee.listerSalles()));
      }
      const debut = animateur.maintenant();
      return animateur.diffuser(c, (d) =>
        lancerEtRediriger(d, ctx, musee, lancer, pari, debut + COUPURE_MS),
      );
    },

    /** 429 en texte : curl n'a que faire d'un JSON. */
    tropDeLancers: (c: Context) =>
      c.text(
        assembler([
          ...titreSection(contexte(c), "LE CROUPIER SOUFFLE UN PEU"),
          ...paragraphe("Trop de lancers en une minute : réessayez dans un instant."),
        ]),
        429,
      ),
  };
}

export type RouletteTerminalController = ReturnType<typeof creerRouletteTerminalController>;
