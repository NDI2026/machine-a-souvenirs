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
import type { Contexte } from "../models/terminal.model";

/**
 * Écrans de la version terminal. Fonctions pures : données du musée → texte de 80 colonnes.
 * Même contenu que le site 3D, autre présentation.
 */

export const MARGE = "  ";
export const LARGEUR_TEXTE = COLONNES - MARGE.length * 2;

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

export type Ligne = string;

/** Texte enveloppé à la largeur utile ; la couleur est appliquée ligne par ligne. */
export function paragraphe(texte: string, peindre: (t: string) => string = (t) => t): Ligne[] {
  return envelopper(texte, LARGEUR_TEXTE).map((ligne) => MARGE + peindre(ligne));
}

export function titreSection(ctx: Contexte, titre: string): Ligne[] {
  return [
    "",
    MARGE + ctx.palette.accent(titre),
    MARGE + ctx.palette.attenue("─".repeat(LARGEUR_TEXTE)),
  ];
}

export type Lien = [commande: string, description: string];

/**
 * Commandes à copier, alignées en colonne. Si une description ne tient pas à droite
 * de sa commande sur 80 colonnes, elle passe au-dessus.
 */
export function blocCommandes(ctx: Contexte, liens: Lien[]): Ligne[] {
  const colonne = Math.max(...liens.map(([cmd]) => largeur(cmd)));
  return liens.flatMap(([cmd, description]) => {
    const peinte = ctx.palette.succes(cmd);
    if (largeur(MARGE) + colonne + 2 + largeur(description) <= COLONNES) {
      return [`${MARGE}${completer(peinte, colonne)}  ${ctx.palette.attenue(description)}`];
    }
    return [MARGE + ctx.palette.attenue(description), `${MARGE}  ${peinte}`];
  });
}

export function curl(ctx: Contexte, chemin: string): string {
  return `curl -sL ${ctx.base}${chemin}`;
}

export function etMaintenant(ctx: Contexte, liens: Lien[]): Ligne[] {
  const commandes: Lien[] = liens.map(([chemin, description]) => [curl(ctx, chemin), description]);
  return [...titreSection(ctx, "ET MAINTENANT ?"), ...blocCommandes(ctx, commandes), ""];
}

export function enTete(ctx: Contexte, titre: string, sousTitre: string, couleur?: string): Ligne[] {
  const peindre = couleur ? ctx.palette.hex(couleur) : ctx.palette.accent;
  return cadre([centrer(ctx.palette.gras(titre), COLONNES - 4), centrer(sousTitre, COLONNES - 4)], {
    bordure: peindre,
  });
}

export function nomPublic(salle: Salle): string {
  return salle.secrete ? "? ? ?" : salle.nom;
}

export const assembler = (lignes: Ligne[]): string => `${lignes.join("\n")}\n`;

// ─── Accueil ────────────────────────────────────────────────────────────────

/** Bloc « manette » de l'accueil : la commande, celle pour la lire d'abord, et l'empreinte. */
function blocManette(ctx: Contexte, empreinte: string): Ligne[] {
  return [
    ...titreSection(ctx, "BONUS · LA MANETTE AU CLAVIER"),
    ...blocCommandes(ctx, [
      [curl(ctx, "/manette.sh"), "la lire avant de la lancer"],
      [`${curl(ctx, "/manette.sh")} | bash`, "visiter au clavier (← → ↑ ↓)"],
    ]),
    `${MARGE}${ctx.palette.attenue("SHA-256 :")} ${empreinte}`,
  ];
}

/**
 * `empreinteManette` : SHA-256 du script /manette.sh servi pour ce site.
 * Absente (URL du site non admise dans un script), le bloc manette n'est pas affiché.
 */
export function ecranAccueil(ctx: Contexte, salles: Salle[], empreinteManette?: string): string {
  const listeSalles = salles.map(
    (salle) =>
      `${MARGE}${ctx.palette.hex(salle.couleur)("●")} ${completer(nomPublic(salle), 22)}` +
      ctx.palette.attenue(
        salle.secrete ? "accessible par la roulette… ou pas" : `/salle/${salle.id}`,
      ),
  );
  return assembler([
    ...enTete(
      ctx,
      "M A C H I N E   À   S O U V E N I R S",
      "le musée des réussites de l'Humanité · 2006 → 2046",
    ),
    "",
    ...paragraphe("Vous revenez de 2046 et vos souvenirs du futur commencent déjà à s'effacer."),
    ...paragraphe("Une roulette géante choisit la salle que vous visitez, ou poussez une porte."),
    ...paragraphe("Dans ce terminal, il ne reste du musée que l'essentiel : ses histoires."),
    ...titreSection(ctx, "LES SALLES"),
    ...listeSalles,
    ...titreSection(ctx, "COMMANDES"),
    ...blocCommandes(ctx, [
      [curl(ctx, "/plan"), "le plan de la rotonde"],
      [curl(ctx, "/salle/espace"), "visiter une salle"],
      [curl(ctx, "/oeuvre/trou-noir-2019"), "lire une œuvre et sa carte"],
      [curl(ctx, "/roulette/live"), "lancer la roulette (animée, ≈ 6 s)"],
      // Entre guillemets : sous zsh (macOS), un « ? » nu est un joker et la commande échoue.
      [`curl -sL "${ctx.base}/?nocolor"`, "tout écran sans couleurs"],
    ]),
    ...(empreinteManette ? blocManette(ctx, empreinteManette) : []),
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
    ...etMaintenant(ctx, [
      ["/roulette/live", "laisser la roulette choisir la salle"],
      ["/salle/planete", "commencer par la salle Planète"],
      ["/", "retour à l'accueil"],
    ]),
  ]);
}

// ─── Salle ──────────────────────────────────────────────────────────────────

/**
 * Commande pour lire l'œuvre, alignée sous son titre si elle tient en 80 colonnes,
 * sinon contre la marge. Une commande ne se coupe jamais (elle doit rester copiable) :
 * si même ainsi elle déborde (URL du site très longue), on n'affiche que le chemin.
 */
function commandeOeuvre(ctx: Contexte, oeuvre: Oeuvre): string {
  const chemin = `/oeuvre/${oeuvre.id}`;
  const commande = curl(ctx, chemin);
  for (const retrait of [MARGE + " ".repeat(6), MARGE]) {
    if (largeur(retrait + commande) <= COLONNES) return retrait + ctx.palette.attenue(commande);
  }
  return `${MARGE}${" ".repeat(6)}${ctx.palette.attenue(`→ ${chemin}`)}`;
}

function ligneOeuvre(ctx: Contexte, oeuvre: Oeuvre): Ligne[] {
  const statut = completer(LIBELLES_STATUT[oeuvre.statut], 9);
  const peindreStatut = oeuvre.statut === "reel" ? ctx.palette.succes : ctx.palette.accent;
  const titre = tronquer(oeuvre.titre, LARGEUR_TEXTE - 16);
  return [
    `${MARGE}${ctx.palette.gras(String(oeuvre.annee))}  ${peindreStatut(statut)} ${titre}`,
    commandeOeuvre(ctx, oeuvre),
  ];
}

export function ecranSalle(ctx: Contexte, salle: Salle, oeuvres: Oeuvre[]): string {
  return assembler([
    ...enTete(
      ctx,
      `SALLE · ${salle.nom.toUpperCase()}`,
      `machine de la salle : ${salle.machine}`,
      salle.couleur,
    ),
    "",
    ...paragraphe(salle.intro),
    ...titreSection(ctx, `LES ŒUVRES (${oeuvres.length})`),
    ...oeuvres.flatMap((oeuvre) => ligneOeuvre(ctx, oeuvre)),
    ...etMaintenant(ctx, [
      ["/plan", "le plan de la rotonde"],
      ["/", "retour à l'accueil"],
    ]),
  ]);
}

// ─── Œuvre ──────────────────────────────────────────────────────────────────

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

export function ecranOeuvre(ctx: Contexte, oeuvre: Oeuvre, salle: Salle | undefined): string {
  const nomSalle = salle ? nomPublic(salle) : oeuvre.salle;
  return assembler([
    ...enTete(
      ctx,
      tronquer(oeuvre.titre.toUpperCase(), COLONNES - 4),
      `${oeuvre.annee} · ${LIBELLES_STATUT[oeuvre.statut]} · salle ${nomSalle}`,
      salle?.couleur,
    ),
    "",
    ...paragraphe(oeuvre.resume, ctx.palette.gras),
    "",
    ...paragraphe(oeuvre.description),
    ...titreSection(ctx, "POURQUOI C'EST UNE RÉUSSITE"),
    ...paragraphe(oeuvre.pourquoi),
    "",
    MARGE + ctx.palette.attenue(tronquer(`Par : ${oeuvre.auteurs}`, LARGEUR_TEXTE)),
    "",
    ...carteTcg(ctx, oeuvre),
    ...etMaintenant(ctx, [
      [`/salle/${oeuvre.salle}`, `retour à la salle ${nomSalle}`],
      ["/plan", "le plan de la rotonde"],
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
      ["/", "retour à l'accueil"],
      ["/plan", "le plan de la rotonde"],
    ]),
  ]);
}
