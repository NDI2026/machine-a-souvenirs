import type { Context } from "hono";
import type { Salle } from "@mas/content";
import type { Contexte } from "../models/terminal.model";
import { imagesDuLancer, vueFinale, type Lancer } from "../services/animation-roulette.service";
import {
  COLONNE_ROUE,
  imageRouletteCellules,
  texteLigneImage,
  type LigneImage,
} from "../services/ecrans-roulette.service";
import { assembler, type Ligne } from "../services/ecrans.service";
import { banniereArrivee, lignePortail } from "../services/fortuna.service";
import { memeCellule, texteCellules } from "../services/roue3d.service";

/**
 * Outils communs aux réponses animées (roulette, Fortuna) : un flux de texte, écrit
 * morceau par morceau, que curl affiche au fil de l'eau. Le curseur ne fait que remonter
 * pour redessiner en place : jamais d'effacement d'écran.
 */

export const ESC = String.fromCodePoint(27);
export const CACHER_CURSEUR = `${ESC}[?25l`;
export const MONTRER_CURSEUR = `${ESC}[?25h`;
const EFFACER_FIN_DE_LIGNE = `${ESC}[K`;

/** Ce dont une animation a besoin : écrire, attendre, savoir si le client est parti. */
export interface Diffusion {
  ecrire: (texte: string) => Promise<unknown>;
  dormir: (ms: number) => Promise<void>;
  maintenant: () => number;
  interrompu: () => boolean;
}

/** En-têtes d'un flux : texte brut, ni cache ni mise en mémoire tampon par un proxy. */
export function preparerFlux(c: Context): void {
  c.header("Content-Type", "text/plain; charset=UTF-8");
  c.header("Cache-Control", "no-store, no-transform");
  c.header("X-Content-Type-Options", "nosniff");
  // Pour un proxy nginx éventuel : ne pas mettre le flux en mémoire tampon.
  c.header("X-Accel-Buffering", "no");
}

/**
 * Remplace un bloc de lignes déjà affiché (`avant`) par un autre de même hauteur :
 * on remonte le curseur, puis chaque ligne est réécrite.
 */
export function redessiner(avant: Ligne[] | undefined, apres: Ligne[]): string {
  const haut = avant ? `${ESC}[${avant.length}A` : "";
  return `${haut}${apres.map((l) => `${l}${EFFACER_FIN_DE_LIGNE}`).join("\n")}\n`;
}

/** Ce qui change sur une ligne de la roue : de la première à la dernière cellule modifiée. */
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
 * Passe d'une image de la roue à la suivante sans effacer l'écran : on remonte le curseur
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

/**
 * La roulette, image par image (≈ 6 s). Au-delà de l'heure `limite`, elle saute
 * directement à la roue arrêtée : la réponse tient toujours dans le temps du jury.
 * Renvoie `false` si le client est parti en route.
 */
export async function diffuserLancer(
  d: Diffusion,
  ctx: Contexte,
  lancer: Lancer,
  limite: number,
): Promise<boolean> {
  const debut = d.maintenant();
  let ecoule = 0;
  let precedente: LigneImage[] | undefined;
  for (const image of imagesDuLancer(lancer)) {
    if (d.interrompu()) return false;
    if (d.maintenant() > limite) {
      const finale = { vue: vueFinale(lancer), phase: "repos" as const, vitesse: 0, delaiMs: 0 };
      await d.ecrire(transitionImage(precedente, imageRouletteCellules(ctx, finale)));
      return true;
    }
    const lignes = imageRouletteCellules(ctx, image);
    await d.ecrire(transitionImage(precedente, lignes));
    precedente = lignes;
    // On vise l'heure prévue de l'image suivante, temps de calcul compris.
    ecoule += image.delaiMs;
    await d.dormir(Math.max(0, debut + ecoule - d.maintenant()));
  }
  return !d.interrompu();
}

/** Durée d'un pas du portail ; il en compte 4 (0 → 100 %). */
export const PAS_PORTAIL_MS = 110;

/**
 * La « redirection » vers la salle tirée : le portail s'ouvre, puis la page de la salle
 * s'affiche, telle que `curl -sL SITE/salle/<id>` la donnerait.
 */
export async function ouvrirPortail(
  d: Diffusion,
  ctx: Contexte,
  salle: Salle | undefined,
  nom: string,
  pageSalle: string | null,
): Promise<void> {
  await d.ecrire("\n");
  let avant: Ligne[] | undefined;
  for (const pourcent of [0, 35, 70, 100]) {
    if (d.interrompu()) return;
    const image = [lignePortail(ctx, salle, nom, pourcent)];
    await d.ecrire(redessiner(avant, image));
    avant = image;
    await d.dormir(PAS_PORTAIL_MS);
  }
  if (salle && pageSalle) await d.ecrire(assembler(banniereArrivee(ctx, salle)) + pageSalle);
}
