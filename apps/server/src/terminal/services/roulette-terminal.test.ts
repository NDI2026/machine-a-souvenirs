import { describe, expect, it } from "vitest";
import stringWidth from "string-width";
import { caseSousBille, etatBille, NB_CASES, PAS, seqRng } from "@mas/core";
import { creerPalette } from "@mas/core/ascii";
import { transitionImage } from "../controllers/roulette.controller";
import type { Contexte } from "../models/terminal.model";
import {
  dureeAnimationMs,
  imagesDuLancer,
  preparerLancer,
  vueFinale,
} from "./animation-roulette.service";
import { imageRoulette, imageRouletteCellules, HAUTEUR_IMAGE } from "./ecrans-roulette.service";
import { dessinerRoue, HAUTEUR_ROUE, LARGEUR_ROUE, luminance } from "./roue3d.service";

const ESC = String.fromCodePoint(27);
const SEQUENCES = new RegExp(`${ESC}\\[[0-9;?]*[A-Za-z]`, "g");
/** Découpe un flux en séquences CSI, retours à la ligne et texte. */
const DECOUPE = new RegExp(`(${ESC}\\[[0-9;?]*[A-Za-z]|\\n)`);
const UNE_SEQUENCE = new RegExp(`^${ESC}\\[([0-9;?]*)([A-Za-z])$`);
const ctx = (couleurs = true): Contexte => ({
  base: "https://machine-a-souvenirs.example.org",
  palette: creerPalette(couleurs),
  couleurs,
});

/** Un lancer déterministe vers la case `index`. */
const lancerVers = (index: number, alea = 500) => preparerLancer(seqRng([index, alea, 300, 1234]));

/**
 * Émulateur de terminal minimal (grille de cases) : interprète les couleurs (en état
 * avant-plan / fond, pas en texte), ESC[nA, ESC[nG, ESC[K et les retours à la ligne,
 * comme le ferait le terminal du jury.
 */
function emuler(flux: string): string[] {
  const grille: string[][] = [];
  let ligne = 0;
  let colonne = 0;
  let avant = "";
  let fond = "";
  const appliquerSgr = (args: string) => {
    const p = args === "" ? [0] : args.split(";").map(Number);
    for (let i = 0; i < p.length; i++) {
      const v = p[i]!;
      if (v === 0) avant = fond = "";
      else if (v === 39) avant = "";
      else if (v === 49) fond = "";
      else if (v === 38 || v === 48) {
        if (v === 38) avant = `256:${p[i + 2]}`;
        else fond = `256:${p[i + 2]}`;
        i += 2;
      } else if ((v >= 30 && v <= 37) || (v >= 90 && v <= 97)) avant = `16:${v}`;
      else avant += `+${v}`; // gras, etc.
    }
  };
  for (const morceau of flux.split(DECOUPE)) {
    if (!morceau) continue;
    if (morceau === "\n") {
      ligne++;
      colonne = 0;
      continue;
    }
    const sequence = UNE_SEQUENCE.exec(morceau);
    if (sequence) {
      const [, args = "", commande] = sequence;
      if (commande === "m") appliquerSgr(args);
      if (commande === "A") ligne -= Number(args || 1);
      if (commande === "G") colonne = Number(args || 1) - 1;
      if (commande === "K") grille[ligne]?.splice(colonne);
      continue;
    }
    for (const c of morceau) {
      grille[ligne] ??= [];
      // Une espace n'affiche pas sa couleur d'avant-plan.
      grille[ligne]![colonne] = `${c === " " ? "" : avant}/${fond}/${c}`;
      colonne++;
    }
  }
  const vide = "// ";
  return grille.map((cases) => {
    const cellules = Array.from(cases, (cel) => cel ?? vide);
    while (cellules.length && cellules.at(-1) === vide) cellules.pop();
    return cellules.join("|");
  });
}

describe("roue en perspective", () => {
  it("tient dans 80 colonnes et une fenêtre de 24 lignes, à chaque image", () => {
    for (const couleurs of [true, false]) {
      for (const image of imagesDuLancer(lancerVers(7))) {
        const lignes = imageRoulette(ctx(couleurs), image);
        expect(lignes).toHaveLength(HAUTEUR_IMAGE);
        expect(HAUTEUR_IMAGE).toBeLessThanOrEqual(23);
        for (const ligne of lignes) {
          expect(stringWidth(ligne.replace(SEQUENCES, ""))).toBeLessThanOrEqual(80);
        }
      }
    }
  });

  it("sans couleurs : aucun code ANSI, la roue reste dessinée en caractères", () => {
    const lignes = dessinerRoue({ rotationRoue: 0 }, false);
    expect(lignes).toHaveLength(HAUTEUR_ROUE);
    expect(lignes.join("")).not.toContain(ESC);
    expect(lignes.join("")).toMatch(/[#%@]/);
    for (const ligne of lignes) expect(ligne.length).toBeLessThanOrEqual(LARGEUR_ROUE);
  });

  it("en couleurs : demi-blocs et palette 256 (pas de truecolor)", () => {
    const texte = dessinerRoue({ rotationRoue: 1 }, true).join("\n");
    expect(texte).toContain("▀");
    expect(texte).toMatch(new RegExp(`${ESC}\\[48;5;\\d+m`));
    expect(texte).not.toMatch(new RegExp(`${ESC}\\[[34]8;2;`));
  });

  it("la luminance va du noir au blanc", () => {
    expect(luminance(16)).toBe(0);
    expect(luminance(231)).toBeCloseTo(1);
    expect(luminance(244)).toBeGreaterThan(luminance(236));
    expect(luminance(7)).toBeGreaterThan(0);
  });
});

describe("lancer animé", () => {
  it.each(Array.from({ length: NB_CASES }, (_, i) => i))(
    "case %i : la bille s'arrête dans la case tirée, face au spectateur",
    (index) => {
      const lancer = lancerVers(index, (index * 97) % 1001);
      expect(lancer.index).toBe(index);
      const fin = etatBille(lancer.plan, lancer.plan.temps.duree);
      expect(caseSousBille(fin)).toBe(index);
      // Devant = angle π à l'écran ; écart maximal 0,6 rad.
      expect(Math.cos(index * PAS - fin.rotationRoue)).toBeLessThan(-0.8);
    },
  );

  it("dure moins de 6,5 s, se termine sur la case allumée", () => {
    const images = imagesDuLancer(lancerVers(3));
    expect(dureeAnimationMs(images)).toBeLessThanOrEqual(6500);
    expect(dureeAnimationMs(images)).toBeGreaterThan(4000);
    const derniere = images.at(-1)!;
    expect(derniere.phase).toBe("repos");
    expect(derniere.vue).toMatchObject({ gagnante: 3, eclat: true });
    // Les cinq temps du lancer apparaissent tous.
    expect(new Set(images.map((i) => i.phase))).toEqual(
      new Set(["lancer", "piste", "chute", "rebonds", "repos"]),
    );
  });

  it("la traînée n'apparaît que quand la bille va vite", () => {
    for (const image of imagesDuLancer(lancerVers(20))) {
      const rapide = ["lancer", "piste", "chute"].includes(image.phase);
      expect((image.vue.trainee ?? []).length > 0).toBe(rapide);
    }
  });

  it("vueFinale : la bille au fond de la case gagnante", () => {
    const lancer = lancerVers(11);
    const vue = vueFinale(lancer);
    expect(vue.bille).toMatchObject({ descente: 1, rebond: 0 });
    expect(caseSousBille({ angleBille: vue.bille!.angle, rotationRoue: vue.rotationRoue })).toBe(
      11,
    );
  });
});

describe("redessin en place (transitionImage)", () => {
  it("appliquer les différences donne exactement l'image complète, à chaque étape", () => {
    for (const couleurs of [true, false]) {
      const images = imagesDuLancer(lancerVers(25)).map((i) =>
        imageRouletteCellules(ctx(couleurs), i),
      );
      let flux = "";
      let precedente: (typeof images)[number] | undefined;
      for (const image of images) {
        flux += transitionImage(precedente, image);
        precedente = image;
        // L'écran après tous les redessins = l'image dessinée seule, case par case.
        expect(emuler(flux)).toEqual(emuler(transitionImage(undefined, image)));
      }
    }
  }, 20_000); // ≈ 2 s seul, mais toute la suite en parallèle peut le ralentir

  it("n'envoie presque rien quand rien ne change", () => {
    const image = imageRouletteCellules(ctx(), imagesDuLancer(lancerVers(1)).at(-1)!);
    const transition = transitionImage(image, image);
    expect(transition).toBe(`${ESC}[${image.length}A${"\n".repeat(image.length)}`);
  });

  it("une image complète pèse bien plus qu'un redessin partiel", () => {
    const images = imagesDuLancer(lancerVers(9)).map((i) => imageRouletteCellules(ctx(), i));
    const complet = images.reduce((n, img) => n + transitionImage(undefined, img).length, 0);
    let partiel = 0;
    images.forEach((img, i) => (partiel += transitionImage(images[i - 1], img).length));
    expect(partiel).toBeLessThan(complet * 0.8);
  });
});
