import type { Oeuvre, Salle } from "@mas/content";
import {
  cadre,
  centrer,
  COLONNES,
  completer,
  envelopper,
  jauge,
  largeur,
  tronquer,
} from "@mas/core/ascii";
import type { Contexte } from "../models/terminal.model";
import {
  assembler,
  blocCommandes,
  cheminOeuvre,
  enTete,
  etMaintenant,
  LARGEUR_TEXTE,
  MARGE,
  nomPublic,
  paragraphe,
  titreSection,
  type Commande,
  type Lien,
  type Ligne,
} from "./ecrans.service";
import { LETTRES, type QuestionQuiz, type Verdict } from "./quiz.service";

/**
 * Fortuna, la croupière du musée, côté terminal : elle pose la question d'une œuvre,
 * contrôle la réponse (animation), puis, si le souvenir est juste, lance la roulette
 * et ouvre le portail vers la salle tirée. Fonctions pures : données → lignes de texte.
 */

const SPINNER = ["⣾", "⣽", "⣻", "⢿", "⡿", "⣟", "⣯", "⣷"];

/** Les étapes du contrôle d'une réponse, et leur avancement (en %). */
export const ETAPES_CONTROLE: ReadonlyArray<readonly [string, number]> = [
  ["Lecture de votre réponse", 15],
  ["Consultation des archives", 45],
  ["Recoupement des souvenirs", 75],
  ["Verdict", 100],
];

const LARGEUR_BOITE = COLONNES - MARGE.length * 2;
const INTERIEUR = LARGEUR_BOITE - 4;

/** Encadré arrondi, à la largeur du texte. */
function boite(peindre: (t: string) => string, lignes: string[]): Ligne[] {
  const bord = "─".repeat(LARGEUR_BOITE - 2);
  return [
    MARGE + peindre(`╭${bord}╮`),
    ...lignes.map((l) => `${MARGE}${peindre("│")} ${completer(l, INTERIEUR)} ${peindre("│")}`),
    MARGE + peindre(`╰${bord}╯`),
  ];
}

/** Lettre et texte d'un choix : « b) M87* ». */
const libelleChoix = (index: number, texte: string) => `${LETTRES[index]}) ${texte}`;

/**
 * Une image du contrôle de la réponse (toujours 6 lignes, redessinées en place) :
 * la question, la réponse lue, l'étape en cours et sa jauge.
 */
export function imageControle(
  ctx: Contexte,
  question: QuestionQuiz,
  choisie: number,
  etape: number,
): Ligne[] {
  const [libelle, pourcent] = ETAPES_CONTROLE[Math.min(etape, ETAPES_CONTROLE.length - 1)]!;
  const toupie = pourcent === 100 ? "◆" : SPINNER[etape % SPINNER.length]!;
  const pleins = Math.round((pourcent / 100) * 24);
  const barre =
    ctx.palette.succes("█".repeat(pleins)) + ctx.palette.attenue("░".repeat(24 - pleins));
  return boite(ctx.palette.accent, [
    ctx.palette.gras(`${ctx.palette.accent(toupie)}  FORTUNA, LA CROUPIÈRE · CONTRÔLE DU SOUVENIR`),
    ctx.palette.attenue(tronquer(`« ${question.q} »`, INTERIEUR)),
    `Votre réponse : ${ctx.palette.gras(tronquer(libelleChoix(choisie, question.choix[choisie]!), INTERIEUR - 16))}`,
    `${barre} ${String(pourcent).padStart(3)} %  ${tronquer(libelle, INTERIEUR - 32)}`,
  ]);
}

/** La question et ses choix, marqués : bonne réponse, et réponse donnée si elle est fausse. */
function lignesChoix(ctx: Contexte, question: QuestionQuiz, choisie?: number): Ligne[] {
  return question.choix.flatMap((texte, i) => {
    const bonne = choisie !== undefined && i === question.bonne;
    const fausse = choisie !== undefined && i === choisie && i !== question.bonne;
    const marque = bonne ? ctx.palette.succes("✓") : fausse ? ctx.palette.alerte("✗") : " ";
    const peindre = bonne ? ctx.palette.succes : fausse ? ctx.palette.alerte : (t: string) => t;
    const note = i === choisie ? "  ← votre réponse" : bonne ? "  ← la bonne réponse" : "";
    // « ␣␣✓␣ » devant, la note derrière la dernière ligne, suite décalée de 3 : 80 colonnes.
    const debut = `${MARGE}  `;
    const place = COLONNES - largeur(debut) - 2 - 3 - largeur(note);
    const lignes = envelopper(libelleChoix(i, texte), place);
    return lignes.map(
      (ligne, n) =>
        `${debut}${n === 0 ? marque : " "} ${peindre(n === 0 ? ligne : `   ${ligne}`)}` +
        (n === lignes.length - 1 ? ctx.palette.attenue(note) : ""),
    );
  });
}

/** Le verdict, sous l'animation de contrôle. */
export function blocVerdict(ctx: Contexte, verdict: Verdict): Ligne[] {
  const { question, choisie, juste } = verdict;
  return [
    "",
    MARGE +
      (juste
        ? ctx.palette.succes(ctx.palette.gras("✓ SOUVENIR CONFIRMÉ"))
        : ctx.palette.alerte(ctx.palette.gras("✗ CE SOUVENIR S'EST BROUILLÉ"))),
    "",
    ...paragraphe(question.q, ctx.palette.gras),
    ...lignesChoix(ctx, question, choisie),
  ];
}

/** Bandeau de la bonne réponse : la roulette se lance d'elle-même. */
export function banniereRoulette(ctx: Contexte): Ligne[] {
  return [
    "",
    ...cadre(
      [
        centrer(ctx.palette.gras("FORTUNA LANCE LA BILLE POUR VOUS"), COLONNES - 4),
        centrer(ctx.palette.attenue("la roulette choisit votre prochaine salle"), COLONNES - 4),
      ],
      { bordure: ctx.palette.succes },
    ),
  ];
}

/** Compte à rebours avant la roulette (redessiné en place). */
export function ligneRedirection(ctx: Contexte, reste: number): Ligne {
  const points = "•".repeat(4 - reste) + ctx.palette.attenue("•".repeat(reste - 1));
  return `${MARGE}${ctx.palette.accent("↻")} Redirection vers la roulette dans ${ctx.palette.gras(String(reste))}  ${points}`;
}

/** Ouverture du portail vers la salle tirée (redessiné en place). */
export function lignePortail(
  ctx: Contexte,
  salle: Salle | undefined,
  nom: string,
  pourcent: number,
): Ligne {
  const peindre = salle ? ctx.palette.hex(salle.couleur) : ctx.palette.accent;
  const barre = peindre(jauge(pourcent, 100, 20));
  return `${MARGE}${peindre("◎")} Ouverture du portail vers ${ctx.palette.gras(tronquer(nom, 24))}  ${barre} ${String(pourcent).padStart(3)} %`;
}

/** Entre le portail et la salle : d'où l'on arrive. */
export function banniereArrivee(ctx: Contexte, salle: Salle): Ligne[] {
  const peindre = ctx.palette.hex(salle.couleur);
  const texte = `▼  LA ROULETTE VOUS CONDUIT DANS LA SALLE ${salle.nom.toUpperCase()}  ▼`;
  return ["", centrer(peindre(ctx.palette.gras(texte)), COLONNES).trimEnd(), ""];
}

// ─── Répondre depuis curl ───────────────────────────────────────────────────

/**
 * La commande pour répondre : un POST sur l'adresse de la salle (la même que sur le site),
 * l'œuvre et la réponse dans le formulaire. Sur une ligne si elle tient après `retrait`
 * colonnes, sinon sur deux (« \ »). `null` si l'URL du site est trop longue.
 */
export function commandeReponse(
  ctx: Contexte,
  oeuvre: Oeuvre,
  numero: number,
  retrait: number,
  reponse = "a",
): Commande | null {
  const url = `${ctx.base}/salle/${oeuvre.salle}`;
  const donnees = [
    `-d oeuvre=${oeuvre.id}`,
    ...(numero > 1 ? [`-d question=${numero}`] : []),
    `-d reponse=${reponse}`,
  ].join(" ");
  const tient = (ligne: string) => retrait + largeur(ligne) <= COLONNES;
  const simple = `curl -sL ${donnees} ${url}`;
  if (tient(simple)) return simple;
  const lignes = [`curl -sL ${url} \\`, `  ${donnees}`];
  return lignes.every(tient) ? lignes : null;
}

/** Bloc « question de Fortuna » de la fiche d'une œuvre. */
export function blocQuestion(ctx: Contexte, question: QuestionQuiz): Ligne[] {
  const titre = `LA QUESTION DE FORTUNA · ${question.numero}/${question.total}`;
  const commande = commandeReponse(ctx, question.oeuvre, question.numero, MARGE.length + 2);
  const lettres = question.choix
    .map((_, i) => LETTRES[i])
    .join(", ")
    .replace(/, ([^,]*)$/, " ou $1");
  return [
    ...titreSection(ctx, titre),
    ...paragraphe(question.q, ctx.palette.gras),
    ...lignesChoix(ctx, question),
    "",
    ...(commande
      ? blocCommandes(ctx, [
          [commande, `répondre (${lettres}) : juste, et la roulette vous emmène`],
        ])
      : paragraphe(
          `Répondez par un POST sur /salle/${question.oeuvre.salle} : oeuvre=${question.oeuvre.id}, reponse=${LETTRES[0]}.`,
          ctx.palette.attenue,
        )),
  ];
}

/** La réponse est fausse : la bonne, ce qu'il fallait retenir, et la question suivante. */
export function ecranMauvaiseReponse(ctx: Contexte, verdict: Verdict, salle: Salle): string {
  const { question } = verdict;
  const suivante = question.numero < question.total ? question.numero + 1 : 1;
  const commande = commandeReponse(ctx, question.oeuvre, suivante, MARGE.length + 2);
  return assembler([
    "",
    ...paragraphe(
      "Pas de roulette cette fois : relisez l'œuvre, puis tentez une autre question.",
      ctx.palette.attenue,
    ),
    ...titreSection(ctx, "CE QU'IL FALLAIT RETENIR"),
    ...paragraphe(tronquer(question.oeuvre.pourquoi, LARGEUR_TEXTE * 3)),
    ...(commande
      ? [
          ...titreSection(ctx, "NOUVELLE CHANCE"),
          ...blocCommandes(ctx, [
            [commande, `la question ${suivante}/${question.total} (réponse a, b ou c)`],
          ]),
        ]
      : []),
    ...etMaintenant(ctx, [
      [cheminOeuvre(question.oeuvre), "relire l'œuvre"],
      [`/salle/${salle.id}`, `retour à la salle ${nomPublic(salle)}`],
      ["/?roulette", "lancer la roulette quand même"],
    ]),
  ]);
}

/** Formulaire incomplet ou réponse illisible : comment répondre. */
export function ecranReponseIllisible(
  ctx: Contexte,
  salle: Salle,
  question: QuestionQuiz | null,
): string {
  const liens: Lien[] = [[`/salle/${salle.id}`, `les œuvres de la salle ${nomPublic(salle)}`]];
  return assembler([
    ...enTete(ctx, "FORTUNA N'A PAS COMPRIS", `salle ${nomPublic(salle)}`, salle.couleur),
    "",
    ...(question
      ? [
          ...paragraphe(
            `Répondez par la lettre d'un choix (${LETTRES.slice(0, question.choix.length).join(", ")}).`,
          ),
          ...blocQuestion(ctx, question),
        ]
      : paragraphe(
          "Choisissez une œuvre de la salle : sa fiche donne la question de Fortuna " +
            "et la commande pour y répondre.",
        )),
    ...etMaintenant(ctx, liens),
  ]);
}
