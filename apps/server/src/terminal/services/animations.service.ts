import type { Salle } from "@mas/content";
import { couleurCase, NB_CASES, ROUE, tirer, type CouleurCase, type Rng } from "@mas/core";
import { completer, tronquer } from "@mas/core/ascii";
import type { MuseeService } from "../../services/musee.service";
import type { Contexte } from "../models/terminal.model";
import { ecranSalle } from "./ecrans.service";

export type FluxTexte = { write: (input: string) => Promise<unknown> };

const SPINNERS_ROULETTE = ["◐", "◓", "◑", "◒"];
const SPINNERS_ORACLE = ["⣾", "⣽", "⣻", "⢿", "⡿", "⣟", "⣯", "⣷"];
const LARGEUR_BOITE = 56;
const INTERIEUR = LARGEUR_BOITE - 4;
const NB_CRANS_ROULETTE = 18;

const attendre = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function libelleCase(musee: MuseeService, salleId: string, revelerSecret: boolean): string {
  const salle = musee.trouverSalle(salleId);
  if (!salle) return salleId;
  return salle.secrete && !revelerSecret ? "? ? ?" : salle.nom;
}

function peindreCaseCouleur(ctx: Contexte, couleur: CouleurCase, texte: string): string {
  if (couleur === "vert") return ctx.palette.succes(texte);
  if (couleur === "rouge") return ctx.palette.alerte(texte);
  return ctx.palette.attenue(texte);
}

/** Encadré simple de largeur fixe (`LARGEUR_BOITE`) utilisé par les animations. */
function boiteSimple(
  peindre: (t: string) => string,
  lignesInterieures: string[],
  double = false,
): string[] {
  const [hg, hd, bg, bd, h, v] = double
    ? ["╔", "╗", "╚", "╝", "═", "║"]
    : ["╭", "╮", "╰", "╯", "─", "│"];
  const bord = h.repeat(LARGEUR_BOITE - 2);
  return [
    `  ${peindre(`${hg}${bord}${hd}`)}`,
    ...lignesInterieures.map((l) => `  ${peindre(v)} ${completer(l, INTERIEUR)} ${peindre(v)}`),
    `  ${peindre(`${bg}${bord}${bd}`)}`,
  ];
}

/** Dessine une frame ASCII de 10 lignes pour la roulette. */
function dessinerRoulette(
  ctx: Contexte,
  musee: MuseeService,
  indexCase: number,
  cran: number,
  termine: boolean,
): string {
  const idxPrec = (indexCase - 1 + NB_CASES) % NB_CASES;
  const idxSuiv = (indexCase + 1) % NB_CASES;

  const idCourant = ROUE[indexCase]!;
  const salleCourante = musee.trouverSalle(idCourant);
  const nomPrec = libelleCase(musee, ROUE[idxPrec]!, false);
  const nomCourant = libelleCase(musee, idCourant, termine);
  const nomSuiv = libelleCase(musee, ROUE[idxSuiv]!, false);

  const cCase = couleurCase(indexCase);
  const pastille = peindreCaseCouleur(ctx, cCase, `● ${cCase.toUpperCase()}`);
  const spin = termine ? "★" : SPINNERS_ROULETTE[cran % SPINNERS_ROULETTE.length]!;

  const longueurPiste = 16;
  const posBille = cran % longueurPiste;
  const piste = Array.from({ length: longueurPiste }, (_, i) =>
    i === posBille ? ctx.palette.accent("●") : ctx.palette.attenue("○"),
  ).join(ctx.palette.attenue("─"));

  const peindreCadre = termine
    ? salleCourante
      ? ctx.palette.hex(salleCourante.couleur)
      : ctx.palette.accent
    : ctx.palette.attenue;

  const flecheG = termine ? ctx.palette.accent("▶▶") : " >";
  const flecheD = termine ? ctx.palette.accent("◀◀") : "< ";
  const nomPeint = salleCourante
    ? ctx.palette.hex(salleCourante.couleur)(tronquer(nomCourant.toUpperCase(), 26))
    : ctx.palette.gras(tronquer(nomCourant.toUpperCase(), 26));

  const ligneCentre = `${flecheG}  ${completer(nomPeint, 28)} ${completer(pastille, 9)} ${flecheD}`;
  const enteteTitre = completer(
    `◎  ROULETTE DE LA MACHINE À SOUVENIRS         [${spin}]`,
    INTERIEUR,
  );
  const ligneStatut = termine
    ? ctx.palette.succes(`  ✨ Direction : ${nomCourant} !`)
    : ctx.palette.attenue(`  Tirage en cours... (case ${String(indexCase).padStart(2, "0")}/36)`);

  const lignes = [
    ...boiteSimple(ctx.palette.accent, [ctx.palette.gras(enteteTitre)]),
    `  Piste : ${piste}`,
    `      ${ctx.palette.attenue(`▲  ${tronquer(nomPrec, 32)}`)}`,
    ...boiteSimple(peindreCadre, [ligneCentre], termine),
    `      ${ctx.palette.attenue(`▼  ${tronquer(nomSuiv, 32)}`)}`,
    ligneStatut,
  ];

  return lignes.map((l) => `${l}\x1b[K`).join("\n");
}

function dessinerOracleBox(
  ctx: Contexte,
  titre: string,
  sousTitre: string,
  etape: string,
  pourcentage: number,
  frameIndex: number,
): string {
  const spin = SPINNERS_ORACLE[frameIndex % SPINNERS_ORACLE.length]!;
  const nbBlocs = Math.round((pourcentage / 100) * 16);
  const barre =
    ctx.palette.succes("█".repeat(nbBlocs)) + ctx.palette.attenue("░".repeat(16 - nbBlocs));

  const lignes = boiteSimple(ctx.palette.accent, [
    ctx.palette.gras(`[${spin}] ${tronquer(titre, INTERIEUR - 4)}`),
    ctx.palette.attenue(tronquer(sousTitre, INTERIEUR)),
    `[${barre}] ${String(pourcentage).padStart(3)}% · ${tronquer(etape, 26)}`,
  ]);

  return lignes.map((l) => `${l}\x1b[K`).join("\n");
}

/** Anime un panneau de progression de l'Oracle IA (génération ou vérification). */
export async function animerOracle(
  stream: FluxTexte,
  ctx: Contexte,
  titre: string,
  sousTitre: string,
  etapes: Array<{ texte: string; pct: number }>,
): Promise<void> {
  for (let i = 0; i < etapes.length; i++) {
    const { texte, pct } = etapes[i]!;
    const frame = dessinerOracleBox(ctx, titre, sousTitre, texte, pct, i);
    const debut = i === 0 ? "" : "\x1b[5A\r";
    await stream.write(`${debut}${frame}\n`);
    await attendre(140);
  }
}

/** Affiche le bandeau de validation réussie puis le compte à rebours vers la roulette. */
export async function animerValidationRoulette(stream: FluxTexte, ctx: Contexte): Promise<void> {
  await stream.write("\x1b[2J\x1b[H");
  const bandeau = boiteSimple(
    ctx.palette.succes,
    [ctx.palette.gras("✓ RÉPONSE VALIDÉE · ROULETTE AUTORISÉE !")],
    true,
  );
  await stream.write(`${bandeau.join("\n")}\n\n`);

  for (const compte of [3, 2, 1]) {
    await stream.write(
      `\r  ${ctx.palette.accent(`Redirection vers la roulette dans ${compte}...`)}`,
    );
    await attendre(200);
  }
}

/**
 * Fait tourner la roulette ASCII, téléporte vers la salle tirée et affiche son écran.
 * Appelle `onSalleAtteinte` dès que la salle gagnante est connue.
 */
export async function animerRouletteEtSalle(
  stream: FluxTexte,
  ctx: Contexte,
  musee: MuseeService,
  rng: Rng,
  onSalleAtteinte?: (salle: Salle) => void,
): Promise<void> {
  const tirage = tirer(rng);
  const salleGagnante = musee.trouverSalle(tirage.salle);

  for (let cran = 0; cran < NB_CRANS_ROULETTE; cran++) {
    const estDernier = cran === NB_CRANS_ROULETTE - 1;
    const indexCase = (tirage.index - (NB_CRANS_ROULETTE - 1 - cran) + NB_CASES * 2) % NB_CASES;
    const frame = dessinerRoulette(ctx, musee, indexCase, cran, estDernier);
    const debut = cran === 0 ? "" : "\x1b[10A\r";
    await stream.write(`${debut}${frame}\n`);

    if (!estDernier) {
      const progression = cran / (NB_CRANS_ROULETTE - 1);
      const delai = Math.round(45 + Math.pow(progression, 2.2) * 180);
      await attendre(delai);
    }
  }

  await attendre(350);

  if (!salleGagnante) {
    const cmd = `curl -sL --max-time 10 ${ctx.base}/salle/${tirage.salle}`;
    await stream.write(`\n  Pour entrer, tapez :\n  ${ctx.palette.succes(cmd)}\n\n`);
    return;
  }

  onSalleAtteinte?.(salleGagnante);

  await stream.write("\n");
  for (const [jaugePortail, pct] of [
    ["████░░░░░░░░", " 33%"],
    ["████████░░░░", " 66%"],
    ["████████████", "100%"],
  ] as const) {
    await stream.write(
      `\r${ctx.palette.succes(`  Ouverture du portail vers ${salleGagnante.nom}... [${jaugePortail}] ${pct}`)}`,
    );
    await attendre(130);
  }
  await attendre(150);

  const oeuvres = musee.oeuvresDeSalle(salleGagnante.id);
  await stream.write("\n\x1b[2J\x1b[H");
  await stream.write(ecranSalle(ctx, salleGagnante, oeuvres, { depuisRoulette: true }));
}
