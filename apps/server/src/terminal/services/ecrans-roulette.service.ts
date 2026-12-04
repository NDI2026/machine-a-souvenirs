import { casesDeSalle, couleurCase, NB_CASES, type PhaseBille, type SalleRoue } from "@mas/core";
import type { Salle } from "@mas/content";
import { centrer, COLONNES, completer, jauge } from "@mas/core/ascii";
import type { Contexte } from "../models/terminal.model";
import { vueFinale, type ImageAnimation, type Lancer } from "./animation-roulette.service";
import {
  assembler,
  blocCommandes,
  curl,
  enTete,
  etMaintenant,
  MARGE,
  nomPublic,
  paragraphe,
  titreSection,
  type Ligne,
} from "./ecrans.service";
import {
  cellulesRoue,
  dessinerRoue,
  HAUTEUR_ROUE,
  texteCellules,
  type Cellule,
  type VueRoue,
} from "./roue3d.service";

/**
 * Écrans de la roulette pour curl : la roue en perspective, fixe (/roulette, POST /roulette)
 * ou animée image par image (/roulette/live).
 */

/** Un pari facultatif, et qui l'a fait. */
export interface Pari {
  salle?: SalleRoue | undefined;
  pseudo?: string | undefined;
}

const MESSAGES: Record<PhaseBille, string> = {
  lancer: "Le croupier lance la bille…",
  piste: "Faites vos jeux… la bille file sur la piste.",
  chute: "Rien ne va plus !",
  rebonds: "La bille rebondit de case en case…",
  repos: "La bille s'arrête.",
};

const LIBELLES_COULEUR = { vert: "verte", rouge: "rouge", noir: "noire" } as const;

/** La roue, décalée d'une colonne pour être centrée dans les 80 colonnes. */
function roue(ctx: Contexte, vue: VueRoue): Ligne[] {
  return dessinerRoue(vue, ctx.couleurs ?? true).map((ligne) => (ligne ? ` ${ligne}` : ""));
}

function titreRoulette(ctx: Contexte): Ligne {
  return centrer(ctx.palette.accent("◎  LA ROULETTE DES SOUVENIRS  ◎"), COLONNES).trimEnd();
}

/** Ligne d'état sous la roue : le message de la phase, et la vitesse de la bille. */
function ligneEtat(ctx: Contexte, phase: PhaseBille, vitesse: number): Ligne {
  const message = completer(ctx.palette.gras(MESSAGES[phase]), 52);
  const compteur = `${ctx.palette.attenue("vitesse")} ${ctx.palette.accent(jauge(Math.round(vitesse * 16), 16, 16))}`;
  return `${MARGE}${message}${compteur}`;
}

/**
 * Une ligne d'image animée : du texte, ou les cellules d'une ligne de la roue
 * (affichées à partir de la colonne 2), que l'on peut comparer d'une image à l'autre.
 */
export type LigneImage = string | Cellule[];

/** Colonne (1 = première) de la première cellule de la roue. */
export const COLONNE_ROUE = 2;

export function texteLigneImage(ligne: LigneImage): string {
  if (typeof ligne === "string") return ligne;
  const texte = texteCellules(ligne);
  return texte ? `${" ".repeat(COLONNE_ROUE - 1)}${texte}` : "";
}

/**
 * Une image de l'animation : toujours le même nombre de lignes,
 * pour que le terminal puisse la redessiner en place.
 */
export function imageRouletteCellules(ctx: Contexte, image: ImageAnimation): LigneImage[] {
  return [
    titreRoulette(ctx),
    ...cellulesRoue(image.vue, ctx.couleurs ?? true),
    "",
    ligneEtat(ctx, image.phase, image.vitesse),
  ];
}

/** Une image de l'animation, en texte. */
export function imageRoulette(ctx: Contexte, image: ImageAnimation): Ligne[] {
  return imageRouletteCellules(ctx, image).map(texteLigneImage);
}

/** Nombre de lignes d'une image (titre + roue + blanc + état). */
export const HAUTEUR_IMAGE = HAUTEUR_ROUE + 3;

function nomSalleRoue(salle: SalleRoue, salles: Salle[]): string {
  const trouvee = salles.find((s) => s.id === salle);
  return trouvee ? nomPublic(trouvee) : salle;
}

/** Le résultat en texte : case, salle, pari éventuel, et où aller ensuite. */
export function blocResultat(ctx: Contexte, lancer: Lancer, pari: Pari, salles: Salle[]): Ligne[] {
  const salle = salles.find((s) => s.id === lancer.salle);
  const nom = nomSalleRoue(lancer.salle, salles);
  const peindre = salle ? ctx.palette.hex(salle.couleur) : ctx.palette.accent;
  const couleur = LIBELLES_COULEUR[couleurCase(lancer.index)];
  const lignes: Ligne[] = [
    ...titreSection(ctx, "RÉSULTAT"),
    `${MARGE}Case ${lancer.index} · ${couleur} · ${peindre("●")} ${ctx.palette.gras(nom.toUpperCase())}`,
  ];
  if (lancer.salle === "zero") {
    lignes.push(...paragraphe("La case verte ! Une porte que personne n'a vue s'entrouvre…"));
  }
  if (pari.salle) {
    const qui = pari.pseudo ? `Pari de ${pari.pseudo}` : "Votre pari";
    const surQuoi = nomSalleRoue(pari.salle, salles);
    const cases = casesDeSalle(pari.salle).length;
    const chances = `${cases} chance${cases > 1 ? "s" : ""} sur ${NB_CASES}`;
    const verdict =
      pari.salle === lancer.salle ? ctx.palette.succes("GAGNÉ !") : ctx.palette.alerte("perdu.");
    lignes.push(`${MARGE}${qui} sur ${surQuoi} : ${verdict} (${chances})`);
  }
  lignes.push(
    ...etMaintenant(ctx, [
      [`/salle/${lancer.salle}`, `visiter la salle ${nom}`],
      ["/roulette/live", "relancer la bille"],
      ["/plan", "le plan de la rotonde"],
    ]),
  );
  return lignes;
}

/** POST /roulette, et la fin de /roulette/live : la roue figée sur la case gagnante. */
export function ecranResultat(ctx: Contexte, lancer: Lancer, pari: Pari, salles: Salle[]): string {
  return assembler([
    titreRoulette(ctx),
    ...roue(ctx, vueFinale(lancer)),
    ...blocResultat(ctx, lancer, pari, salles),
  ]);
}

/** GET /roulette : la roue au repos, les règles et les commandes pour jouer. */
export function ecranRoulette(ctx: Contexte): string {
  return assembler([
    ...enTete(ctx, "LA ROULETTE DES SOUVENIRS", "37 cases · 6 par salle · 1 case verte"),
    ...roue(ctx, { rotationRoue: 0 }),
    "",
    ...paragraphe(
      "Le serveur tire la case, puis la bille suit la même physique que dans le musée 3D. " +
        "Chaque salle a 6 cases sur 37. La case verte mène ailleurs…",
    ),
    ...titreSection(ctx, "JOUER"),
    // Des commandes courtes, sans « ? » (joker sous zsh), copiables telles quelles partout.
    ...blocCommandes(ctx, [
      [curl(ctx, "/roulette/live"), "lancer la bille (animation ≈ 6 s)"],
      [curl(ctx, "/roulette/live/espace"), "parier sur une salle (ici Espace)"],
      [`curl -sL -d pari=espace ${ctx.base}/roulette`, "résultat direct, sans animation"],
    ]),
    "",
    ...paragraphe(
      "Paris possibles : planete, espace, mobilite, numerique, societe, loisirs, zero. " +
        "Ajoutez -d pseudo=moi au tirage direct pour signer votre pari.",
      ctx.palette.attenue,
    ),
    ...etMaintenant(ctx, [
      ["/plan", "le plan de la rotonde"],
      ["/", "retour à l'accueil"],
    ]),
  ]);
}
