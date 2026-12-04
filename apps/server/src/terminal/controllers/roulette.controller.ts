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
import { imagesDuLancer, preparerLancer, vueFinale } from "../services/animation-roulette.service";
import {
  blocResultat,
  ecranResultat,
  ecranRoulette,
  COLONNE_ROUE,
  imageRouletteCellules,
  texteLigneImage,
  type LigneImage,
  type Pari,
} from "../services/ecrans-roulette.service";
import { memeCellule, texteCellules } from "../services/roue3d.service";
import { assembler, etMaintenant, paragraphe, titreSection } from "../services/ecrans.service";
import { creerLecteurContexte } from "./contexte";

const ESC = String.fromCodePoint(27);
const CACHER_CURSEUR = `${ESC}[?25l`;
const MONTRER_CURSEUR = `${ESC}[?25h`;
const EFFACER_FIN_DE_LIGNE = `${ESC}[K`;

/** Au-delà, l'animation s'arrête net et le résultat s'affiche (le défi impose moins de 8 s). */
export const COUPURE_MS = 7000;

/** Ce qui change sur une ligne : de la première à la dernière cellule modifiée de la roue. */
function plageModifiee(avant: LigneImage, apres: LigneImage): string | null {
  if (typeof avant === "string" || typeof apres === "string") {
    if (avant === apres) return null;
    return `${texteLigneImage(apres)}${EFFACER_FIN_DE_LIGNE}`;
  }
  let debut = 0;
  while (debut < apres.length && memeCellule(avant[debut]!, apres[debut]!)) debut++;
  if (debut === apres.length) return null;
  let fin = apres.length - 1;
  while (fin > debut && memeCellule(avant[fin]!, apres[fin]!)) fin--;
  // ESC[nG : aller à la colonne n, puis ne réécrire que la plage modifiée.
  return `${ESC}[${COLONNE_ROUE + debut}G${texteCellules(apres.slice(debut, fin + 1), false)}`;
}

/**
 * Passe d'une image à la suivante sans effacer l'écran : on remonte le curseur
 * en haut de l'image, puis on ne réécrit, ligne par ligne, que ce qui a changé.
 * Pas de scintillement, et beaucoup moins d'octets à envoyer (utile en 4G).
 */
export function transitionImage(avant: LigneImage[] | undefined, apres: LigneImage[]): string {
  if (!avant) return `${apres.map(texteLigneImage).join("\n")}\n`;
  let texte = `${ESC}[${avant.length}A`;
  for (const [i, ligne] of apres.entries()) {
    texte += `${plageModifiee(avant[i] ?? "", ligne) ?? ""}\n`;
  }
  return texte;
}

/** Roulette du terminal : GET /roulette, GET /roulette/live et POST /roulette. */
export function creerRouletteTerminalController(
  musee: MuseeService,
  options: OptionsTerminal = {},
) {
  const contexte = creerLecteurContexte(options.urlPublique);
  const rng = options.rng ?? creerCryptoRng(randomInt);
  const maintenant = options.maintenant ?? Date.now;
  const dormir =
    options.dormir ?? ((ms: number) => new Promise<void>((fin) => setTimeout(fin, ms)));
  const limites = options.limitesRoulette ?? LIMITES_ROULETTE_PAR_DEFAUT;
  let animationsEnCours = 0;

  const pariInvalide = (c: Context, ctx: Contexte) =>
    c.text(
      assembler([
        ...titreSection(ctx, "PARI INVALIDE"),
        ...paragraphe(
          "pari : planete, espace, mobilite, numerique, societe, loisirs ou zero. " +
            "pseudo : 24 caractères au plus (lettres, chiffres, espace, _ et -).",
        ),
        ...etMaintenant(ctx, [["/roulette", "les règles et les commandes"]]),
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
    /** GET /roulette : la roue au repos et les commandes pour jouer. */
    regles: async (c: Context<EnvTerminal>, next: Next) => {
      if (!c.var.terminal) return next();
      return c.text(ecranRoulette(contexte(c)));
    },

    /** POST /roulette : tirage immédiat, roue figée sur le résultat (lisible dans une copie). */
    tirage: async (c: Context<EnvTerminal>, next: Next) => {
      if (!c.var.terminal) return next();
      const ctx = contexte(c);
      const pari = lirePari(await c.req.parseBody());
      if (!pari) return pariInvalide(c, ctx);
      return c.text(ecranResultat(ctx, preparerLancer(rng), pari, musee.listerSalles()));
    },

    /** GET /roulette/live : la bille lancée, image par image (≈ 6 s), puis le résultat. */
    animation: async (c: Context<EnvTerminal>, next: Next) => {
      if (!c.var.terminal) return next();
      const ctx = contexte(c);
      // Pari dans le chemin (/roulette/live/espace) ou en paramètre (?pari=espace).
      const parChemin = c.req.param("pari");
      const pari = lirePari({ ...c.req.query(), ...(parChemin ? { pari: parChemin } : {}) });
      if (!pari) return pariInvalide(c, ctx);
      const lancer = preparerLancer(rng);
      const salles = musee.listerSalles();

      // Trop d'animations en cours : le résultat fixe, tout de suite.
      if (animationsEnCours >= limites.animationsSimultanees) {
        return c.text(ecranResultat(ctx, lancer, pari, salles));
      }

      c.header("Content-Type", "text/plain; charset=UTF-8");
      c.header("Cache-Control", "no-store, no-transform");
      c.header("X-Content-Type-Options", "nosniff");
      // Pour un proxy nginx éventuel : ne pas mettre le flux en mémoire tampon.
      c.header("X-Accel-Buffering", "no");

      animationsEnCours++;
      return stream(c, async (flux) => {
        let interrompu = false;
        flux.onAbort(() => {
          interrompu = true;
        });
        try {
          const debut = maintenant();
          let ecoule = 0;
          let precedente: LigneImage[] | undefined;
          let coupe = false;
          await flux.write(CACHER_CURSEUR);
          for (const image of imagesDuLancer(lancer)) {
            if (interrompu) break;
            if (maintenant() - debut > COUPURE_MS) {
              coupe = true;
              break;
            }
            const lignes = imageRouletteCellules(ctx, image);
            await flux.write(transitionImage(precedente, lignes));
            precedente = lignes;
            // On vise l'heure prévue de l'image suivante, temps de calcul compris.
            ecoule += image.delaiMs;
            await dormir(Math.max(0, debut + ecoule - maintenant()));
          }
          if (!interrompu) {
            if (coupe) {
              // Coupé avant la fin : on saute directement à la roue arrêtée.
              const finale = {
                vue: vueFinale(lancer),
                phase: "repos" as const,
                vitesse: 0,
                delaiMs: 0,
              };
              await flux.write(transitionImage(precedente, imageRouletteCellules(ctx, finale)));
            }
            await flux.write(MONTRER_CURSEUR);
            await flux.write(assembler(blocResultat(ctx, lancer, pari, salles)));
          }
        } finally {
          animationsEnCours--;
        }
      });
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
