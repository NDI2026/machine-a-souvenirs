import type { Oeuvre, Salle } from "@mas/content";
import {
  cadre,
  centrer,
  COLONNES,
  completer,
  envelopper,
  jauge,
  juxtaposer,
  largeur,
  tronquer,
} from "@mas/core/ascii";
import type { OeuvreTerminal } from "../../services/crud_salle";
import type { Contexte } from "../models/terminal.model";
import { illustrationOeuvre } from "./illustrations";
import type { QuestionIa, ResultatVerificationIa } from "./quiz-ia.service";

/**
 * Écrans de la version terminal. Fonctions pures : données du musée → texte de 80 colonnes.
 * Même contenu que le site 3D, autre présentation.
 */

const MARGE = "  ";
const LARGEUR_TEXTE = COLONNES - MARGE.length * 2;
const PREFIXE_CURL = "curl -sL --max-time 10 ";

const LIBELLES_STATUT: Record<Oeuvre["statut"], string> = {
  reel: "RÉEL",
  futur: "FUTUR",
  corrompu: "CORROMPU",
};

const LIBELLES_RARETE: Record<Oeuvre["carte"]["rarete"], string> = {
  commune: "COMMUNE",
  rare: "RARE",
  epique: "ÉPIQUE",
  legendaire: "LÉGENDAIRE",
};

/** Position des salles sur le plan, dans le sens de visite (voir PLAN-2D). */
const DISPOSITION_PLAN = {
  haut: "loisirs",
  hautGauche: "planete",
  hautDroite: "espace",
  gauche: "zero",
  droite: "mobilite",
  basGauche: "societe",
  basDroite: "numerique",
} as const;

type Ligne = string;

export interface LienCommande {
  chemin: string;
  description: string;
  guillemets?: boolean;
}

/** Texte enveloppé à la largeur utile ; la couleur est appliquée ligne par ligne. */
function paragraphe(texte: string, peindre: (t: string) => string = (t) => t): Ligne[] {
  return envelopper(texte, LARGEUR_TEXTE).map((ligne) => MARGE + peindre(ligne));
}

function titreSection(ctx: Contexte, titre: string): Ligne[] {
  return [
    "",
    MARGE + ctx.palette.accent(titre),
    MARGE + ctx.palette.attenue("─".repeat(LARGEUR_TEXTE)),
  ];
}

export function formaterCurl(ctx: Contexte, chemin: string, guillemets = false): string {
  const url = `${ctx.base}${chemin}`;
  return `${PREFIXE_CURL}${guillemets ? `"${url}"` : url}`;
}

/**
 * Formate une commande `curl -sL --max-time 10 <url>` en garantissant qu'aucune ligne
 * ne dépasse 80 colonnes (passage à la ligne avec `\` si l'URL est longue).
 */
export function lignesCommande(
  ctx: Contexte,
  chemin: string,
  indent = MARGE,
  guillemets = false,
): Ligne[] {
  const urlBrut = `${ctx.base}${chemin}`;
  const url = guillemets ? `"${urlBrut}"` : urlBrut;
  const cmdComplete = `${PREFIXE_CURL}${url}`;

  if (largeur(indent) + largeur(cmdComplete) <= COLONNES) {
    return [indent + ctx.palette.succes(cmdComplete)];
  }

  const indentSuite = largeur(`${indent}  `) + largeur(url) <= COLONNES ? `${indent}  ` : MARGE;
  if (largeur(indentSuite) + largeur(url) <= COLONNES) {
    return [
      indent + ctx.palette.succes("curl -sL --max-time 10 \\"),
      indentSuite + ctx.palette.succes(url),
    ];
  }

  return envelopper(cmdComplete, COLONNES - largeur(indent)).map(
    (morceau) => indent + ctx.palette.succes(morceau),
  );
}

/**
 * Commandes à copier, alignées en colonne. Si une description ne tient pas à droite
 * de sa commande sur 80 colonnes, elle passe au-dessus.
 */
function blocCommandes(ctx: Contexte, liens: LienCommande[]): Ligne[] {
  const commandes = liens.map((l) => formaterCurl(ctx, l.chemin, l.guillemets));
  const colonne = Math.max(...commandes.map((cmd) => largeur(cmd)));

  return liens.flatMap((lien, index) => {
    const cmd = commandes[index]!;
    const tientSurUneLigne = largeur(MARGE) + colonne + 2 + largeur(lien.description) <= COLONNES;

    if (tientSurUneLigne) {
      return [
        `${MARGE}${completer(ctx.palette.succes(cmd), colonne)}  ${ctx.palette.attenue(lien.description)}`,
      ];
    }

    return [
      MARGE + ctx.palette.attenue(lien.description),
      ...lignesCommande(ctx, lien.chemin, `${MARGE}  `, lien.guillemets),
    ];
  });
}

function etMaintenant(ctx: Contexte, liens: LienCommande[]): Ligne[] {
  return [...titreSection(ctx, "ET MAINTENANT ?"), ...blocCommandes(ctx, liens), ""];
}

function enTete(ctx: Contexte, titre: string, sousTitre: string, couleur?: string): Ligne[] {
  const peindre = couleur ? ctx.palette.hex(couleur) : ctx.palette.accent;
  return cadre([centrer(ctx.palette.gras(titre), COLONNES - 4), centrer(sousTitre, COLONNES - 4)], {
    bordure: peindre,
  });
}

function nomPublic(salle: Salle): string {
  return salle.secrete ? "? ? ?" : salle.nom;
}

const assembler = (lignes: Ligne[]): string => `${lignes.join("\n")}\n`;

// ─── Accueil ────────────────────────────────────────────────────────────────

export function ecranAccueil(ctx: Contexte): string {
  return assembler([
    ...enTete(
      ctx,
      "M A C H I N E   À   S O U V E N I R S",
      "le musée des réussites de l'Humanité · 2006 → 2046",
    ),
    "",
    ...paragraphe("Bienvenue, voyageur du temps."),
    ...paragraphe("Vous revenez de 2046 et vos souvenirs du futur commencent déjà à s'effacer."),
    ...paragraphe("Le musée est là pour vous aider à vous souvenir de ce qui a fonctionné."),
    "",
    ...titreSection(ctx, "VOTRE MISSION"),
    ...paragraphe(
      "Tournez la roulette pour explorer une salle au hasard, ou ouvrez le plan pour choisir votre parcours (6 salles publiques + 1 salle secrète ? ? ?).",
    ),
    ...titreSection(ctx, "COMMANDES PRINCIPALES"),
    ...blocCommandes(ctx, [
      { chemin: "/jouer", description: "Tourner la roulette ASCII (salle aléatoire)" },
      { chemin: "/plan", description: "Voir le plan et accéder aux salles manuellement" },
    ]),
    "",
    MARGE + ctx.palette.attenue("Dans un navigateur, la même adresse ouvre le musée en 3D."),
    "",
  ]);
}

// ─── Plan ───────────────────────────────────────────────────────────────────

const LARGEUR_BOITE = 18;

export function boiteSalle(ctx: Contexte, salle: Salle | undefined): Ligne[] {
  const interieur = LARGEUR_BOITE - 2;
  const peindre = salle ? ctx.palette.hex(salle.couleur) : ctx.palette.attenue;
  const texte = salle ? envelopper(nomPublic(salle), interieur) : [];
  const [premiere = "", seconde = ""] =
    texte.length > 2 ? [tronquer(texte.join(" "), interieur)] : texte;
  const ligne = (contenu: string) =>
    peindre("│") + centrer(peindre(contenu), interieur) + peindre("│");
  return [
    peindre(`┌${"─".repeat(interieur)}┐`),
    ligne(premiere),
    ligne(seconde),
    peindre(`└${"─".repeat(interieur)}┘`),
  ];
}

export function ecranPlan(ctx: Contexte, salles: Salle[]): string {
  const boite = (id: string) =>
    boiteSalle(
      ctx,
      salles.find((s) => s.id === id),
    );
  const d = DISPOSITION_PLAN;
  const roulette = [
    "╭────────────────╮",
    "│   ◎ ROULETTE   │",
    "│    CENTRALE    │",
    "╰────────────────╯",
  ].map((l) => ctx.palette.accent(l));

  const listeSalles: LienCommande[] = salles
    .filter((s) => !s.secrete)
    .map((s) => ({ chemin: `/salle/${s.id}`, description: `Accéder à la salle ${s.nom}` }));

  return assembler([
    ...enTete(ctx, "PLAN DE LA ROTONDE", "sens de visite : horaire, depuis l'entrée"),
    "",
    ...juxtaposer([{ colonne: 31, lignes: boite(d.haut) }]),
    ...juxtaposer([
      { colonne: 8, lignes: boite(d.hautGauche) },
      { colonne: 54, lignes: boite(d.hautDroite) },
    ]),
    ...juxtaposer([
      { colonne: 0, lignes: boite(d.gauche) },
      { colonne: 31, lignes: roulette },
      { colonne: 62, lignes: boite(d.droite) },
    ]),
    ...juxtaposer([
      { colonne: 8, lignes: boite(d.basGauche) },
      { colonne: 54, lignes: boite(d.basDroite) },
    ]),
    centrer("▲", COLONNES).trimEnd(),
    centrer(ctx.palette.gras("ENTRÉE · vous êtes ici"), COLONNES).trimEnd(),
    ...titreSection(ctx, "ACCÈS DIRECT AUX SALLES"),
    ...blocCommandes(ctx, listeSalles),
    ...etMaintenant(ctx, [
      { chemin: "/jouer", description: "Tourner la roulette ASCII (salle aléatoire)" },
      { chemin: "/", description: "Retour à l'accueil" },
    ]),
  ]);
}

// ─── Salle ──────────────────────────────────────────────────────────────────

function ligneOeuvre(ctx: Contexte, oeuvre: Oeuvre): Ligne[] {
  const statut = completer(LIBELLES_STATUT[oeuvre.statut], 9);
  const peindreStatut =
    oeuvre.statut === "reel"
      ? ctx.palette.succes
      : oeuvre.statut === "corrompu"
        ? ctx.palette.alerte
        : ctx.palette.accent;
  const titre = tronquer(oeuvre.titre, LARGEUR_TEXTE - 16);
  const resumeCourt = tronquer(oeuvre.resume, LARGEUR_TEXTE - 6);
  return [
    `${MARGE}${ctx.palette.gras(String(oeuvre.annee))}  ${peindreStatut(statut)} ${titre}`,
    `${MARGE}      ${ctx.palette.attenue(resumeCourt)}`,
    ...lignesCommande(ctx, `/salle/${oeuvre.salle}/${oeuvre.id}`, `${MARGE}  `),
  ];
}

export function ecranSalle(
  ctx: Contexte,
  salle: Salle,
  oeuvres: Oeuvre[],
  options: { depuisRoulette?: boolean } = {},
): string {
  return assembler([
    ...enTete(
      ctx,
      `SALLE · ${salle.nom.toUpperCase()}`,
      `machine de la salle : ${salle.machine}`,
      salle.couleur,
    ),
    "",
    ...(options.depuisRoulette
      ? [
          ...paragraphe(
            "Téléportation réussie ! Choisissez une œuvre ci-dessous avec curl pour la découvrir :",
            ctx.palette.succes,
          ),
          "",
        ]
      : []),
    ...paragraphe(salle.intro),
    ...titreSection(ctx, `LES ŒUVRES (${oeuvres.length})`),
    ...oeuvres.flatMap((oeuvre) => ligneOeuvre(ctx, oeuvre)),
    ...etMaintenant(ctx, [
      { chemin: "/rejouer", description: "Rejouer à la roulette (question IA sur cette salle)" },
      { chemin: "/plan", description: "Voir le plan de la rotonde" },
      { chemin: "/", description: "Retour à l'accueil" },
    ]),
  ]);
}

// ─── Œuvre ──────────────────────────────────────────────────────────────────

function encadrerIllustration(
  ctx: Contexte,
  oeuvre: OeuvreTerminal,
  salle: Salle | undefined,
): Ligne[] {
  const peindre = salle ? ctx.palette.hex(salle.couleur) : ctx.palette.accent;
  const lignes = illustrationOeuvre(oeuvre.id, oeuvre.artefact);
  const largeurMax = Math.max(...lignes.map((l) => largeur(l)));
  const largeurBoite = Math.min(COLONNES - MARGE.length * 2, Math.max(largeurMax + 4, 38));
  const interieur = largeurBoite - 2;

  return [
    MARGE + peindre(`╭${"─".repeat(interieur)}╮`),
    ...lignes.map((l) => `${MARGE}${peindre("│")}${centrer(peindre(l), interieur)}${peindre("│")}`),
    MARGE + peindre(`╰${"─".repeat(interieur)}╯`),
  ];
}

function carteTcg(ctx: Contexte, oeuvre: Oeuvre): Ligne[] {
  const { carte } = oeuvre;
  const peindre =
    carte.rarete === "legendaire" || carte.rarete === "epique"
      ? ctx.palette.accent
      : ctx.palette.gras;
  const interieur = 30;
  const titre = ` CARTE · ${LIBELLES_RARETE[carte.rarete]} `;
  const stat = (nom: string, valeur: number) =>
    `${peindre("│")} ${completer(`${completer(nom, 7)} ${jauge(valeur, 10)} ${String(valeur).padStart(2)}`, interieur - 2)} ${peindre("│")}`;
  return [
    MARGE + peindre(`┌─${titre}${"─".repeat(interieur - 1 - largeur(titre))}┐`),
    MARGE + stat("Impact", carte.impact),
    MARGE + stat("Audace", carte.audace),
    MARGE + stat("Éco", carte.eco),
    MARGE + peindre(`└${"─".repeat(interieur)}┘`),
  ];
}

export function ecranOeuvre(
  ctx: Contexte,
  oeuvre: OeuvreTerminal,
  salle: Salle | undefined,
): string {
  const nomSalle = salle ? nomPublic(salle) : oeuvre.salle;
  const creditLigne = oeuvre.credit
    ? [
        MARGE +
          ctx.palette.attenue(
            tronquer(`Crédit : ${oeuvre.credit.auteur} (${oeuvre.credit.licence})`, LARGEUR_TEXTE),
          ),
      ]
    : [];

  return assembler([
    ...enTete(
      ctx,
      tronquer(oeuvre.titre.toUpperCase(), COLONNES - 4),
      `${oeuvre.annee} · ${LIBELLES_STATUT[oeuvre.statut]} · salle ${nomSalle}`,
      salle?.couleur,
    ),
    "",
    ...encadrerIllustration(ctx, oeuvre, salle),
    "",
    ...paragraphe(oeuvre.resume, ctx.palette.gras),
    "",
    ...paragraphe(oeuvre.description),
    ...titreSection(ctx, "POURQUOI C'EST UNE RÉUSSITE"),
    ...paragraphe(oeuvre.pourquoi),
    "",
    MARGE + ctx.palette.attenue(tronquer(`Par : ${oeuvre.auteurs}`, LARGEUR_TEXTE)),
    ...creditLigne,
    "",
    ...carteTcg(ctx, oeuvre),
    ...etMaintenant(ctx, [
      {
        chemin: `/salle/${oeuvre.salle}`,
        description: `Retourner dans la salle ${nomSalle} (œuvres disponibles)`,
      },
      { chemin: "/rejouer", description: "Rejouer à la roulette (question IA)" },
      { chemin: "/plan", description: "Voir le plan de la rotonde" },
    ]),
  ]);
}

// ─── Rejouer ────────────────────────────────────────────────────────────────

export function ecranRejouer(ctx: Contexte, salle: Salle, question: QuestionIa): string {
  return assembler([
    ...enTete(ctx, "ORACLE MÉMORIEL · QUESTION IA", `Salle visitée : ${salle.nom}`, salle.couleur),
    "",
    ...paragraphe(
      "Pour obtenir l'autorisation de rejouer à la roulette, répondez à cette question sur la salle que vous venez de visiter.",
    ),
    ...titreSection(ctx, "QUESTION"),
    ...paragraphe(question.question, ctx.palette.gras),
    "",
    ...paragraphe(`Indice : ${question.indice}`, ctx.palette.attenue),
    ...titreSection(ctx, "RÉPONDRE"),
    ...paragraphe("Copiez la commande ci-dessous en remplaçant VOTRE_REPONSE :"),
    ...lignesCommande(ctx, "/rejouer?reponse=VOTRE_REPONSE", MARGE, true),
    ...etMaintenant(ctx, [
      { chemin: `/salle/${salle.id}`, description: `Retourner dans la salle ${salle.nom}` },
      { chemin: "/plan", description: "Voir le plan de la rotonde" },
    ]),
  ]);
}

export function ecranRejouerSansSalle(ctx: Contexte): string {
  return assembler([
    ...enTete(ctx, "ORACLE MÉMORIEL · REJOUER", "Aucune salle visitée récemment"),
    "",
    ...paragraphe(
      "Vous n'avez pas encore visité de salle. Explorez une salle ou lancez la roulette pour commencer votre parcours !",
    ),
    ...etMaintenant(ctx, [
      { chemin: "/jouer", description: "Tourner la roulette ASCII (salle aléatoire)" },
      { chemin: "/plan", description: "Voir le plan pour accéder aux salles" },
      { chemin: "/", description: "Retour à l'accueil" },
    ]),
  ]);
}

export function ecranValider(
  ctx: Contexte,
  salle: Salle,
  resultat: ResultatVerificationIa,
  question?: QuestionIa,
): string {
  if (resultat.valide) {
    return assembler([
      ...enTete(ctx, "BRAVO · ACCÈS AUTORISÉ", `Salle : ${salle.nom}`, "#22c55e"),
      "",
      ...paragraphe(resultat.explication, ctx.palette.succes),
      ...etMaintenant(ctx, [
        { chemin: "/jouer", description: "Tourner la roulette !" },
        { chemin: "/", description: "Retour à l'accueil" },
      ]),
    ]);
  }

  return assembler([
    ...enTete(ctx, "DOMMAGE · RÉPONSE INCORRECTE", `Salle : ${salle.nom}`, "#ef4444"),
    "",
    ...paragraphe(resultat.explication, ctx.palette.alerte),
    ...(question ? ["", ...paragraphe(`Indice : ${question.indice}`, ctx.palette.attenue)] : []),
    ...etMaintenant(ctx, [
      { chemin: "/rejouer", description: "Réessayer la question IA" },
      { chemin: `/salle/${salle.id}`, description: `Relire les œuvres de ${salle.nom}` },
      { chemin: "/plan", description: "Voir le plan de la rotonde" },
    ]),
  ]);
}

// ─── Introuvable ────────────────────────────────────────────────────────────

export function ecranIntrouvable(ctx: Contexte, chemin: string): string {
  return assembler([
    ...enTete(ctx, "404 · LA BILLE EST SORTIE DU CYLINDRE", tronquer(chemin, COLONNES - 8)),
    "",
    ...paragraphe("Ce souvenir n'existe pas, ou il s'est déjà effacé."),
    ...etMaintenant(ctx, [
      { chemin: "/", description: "Retour à l'accueil" },
      { chemin: "/plan", description: "Voir le plan de la rotonde" },
      { chemin: "/jouer", description: "Tourner la roulette" },
    ]),
  ]);
}
