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
import { illustrationOeuvre } from "./illustrations";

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

/** Une commande à copier : une ligne, ou plusieurs liées par « \ ». */
export type Commande = string | string[];

export type Lien = [commande: Commande, description: string];

/** Retrait d'une commande affichée seule sous sa description. */
const RETRAIT_COMMANDE = MARGE.length + 2;

/**
 * Commandes à copier, alignées en colonne, la description à droite. Si une seule ne tient
 * pas ainsi sur 80 colonnes (ou tient sur plusieurs lignes), toutes les descriptions passent
 * au-dessus de leur commande : un bloc garde une seule mise en page.
 */
export function blocCommandes(ctx: Contexte, liens: Lien[]): Ligne[] {
  const simples = liens.flatMap(([cmd]) => (typeof cmd === "string" ? [largeur(cmd)] : []));
  const colonne = Math.max(0, ...simples);
  const enColonne = liens.every(
    ([cmd, description]) =>
      typeof cmd === "string" && largeur(MARGE) + colonne + 2 + largeur(description) <= COLONNES,
  );
  return liens.flatMap(([cmd, description]) => {
    if (enColonne && typeof cmd === "string") {
      return [
        `${MARGE}${completer(ctx.palette.succes(cmd), colonne)}  ${ctx.palette.attenue(description)}`,
      ];
    }
    const lignes = typeof cmd === "string" ? [cmd] : cmd;
    return [
      MARGE + ctx.palette.attenue(description),
      ...lignes.map((ligne) => " ".repeat(RETRAIT_COMMANDE) + ctx.palette.succes(ligne)),
    ];
  });
}

/**
 * `curl -sL URL` vers une adresse du site. Avec des paramètres, l'URL est entre guillemets :
 * sous zsh (macOS), un « ? » nu est un joker et la commande échoue.
 */
export function curl(ctx: Contexte, chemin: string): string {
  const url = `${ctx.base}${chemin}`;
  return chemin.includes("?") ? `curl -sL "${url}"` : `curl -sL ${url}`;
}

/**
 * Commande vers `chemin`, pour une ligne qui commence après `retrait` colonnes :
 * sur une ligne si elle tient ; sinon, s'il y a des paramètres, sur deux lignes avec
 * `curl -sLG URL \` puis `-d param` (curl -G recolle les paramètres : c'est la même URL).
 * Une URL ne se coupe jamais (elle doit rester copiable) : `null` si rien ne tient.
 */
export function commandeCurl(
  ctx: Contexte,
  chemin: string,
  retrait: number,
  forme: "auto" | "deux-lignes" = "auto",
): Commande | null {
  const tient = (ligne: string) => retrait + largeur(ligne) <= COLONNES;
  const simple = curl(ctx, chemin);
  if (forme === "auto" && tient(simple)) return simple;
  const debut = chemin.indexOf("?");
  if (debut < 0) return null;
  const parametres = chemin.slice(debut + 1).split("&");
  const lignes = [
    `curl -sLG ${ctx.base}${chemin.slice(0, debut)} \\`,
    `  ${parametres.map((p) => `-d ${p}`).join(" ")}`,
  ];
  return lignes.every(tient) ? lignes : null;
}

/** Commande vers une adresse du site, pour un bloc de commandes ; le chemin seul en dernier recours. */
export function lien(ctx: Contexte, chemin: string): Commande {
  return commandeCurl(ctx, chemin, RETRAIT_COMMANDE) ?? `→ ${chemin}`;
}

export function etMaintenant(ctx: Contexte, liens: Lien[]): Ligne[] {
  const commandes: Lien[] = liens.map(([chemin, description]) => [
    lien(ctx, String(chemin)),
    description,
  ]);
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

// ─── Plan de la rotonde (le hall, comme dans le musée 3D) ───────────────────

const INTERIEUR_BOITE = 16;

/** Une boîte du plan : 3 lignes intérieures, contenu centré, bordure à la couleur de la salle. */
function boite(peindre: (t: string) => string, contenu: string[]): Ligne[] {
  const ligne = (texte: string) => peindre("│") + centrer(texte, INTERIEUR_BOITE) + peindre("│");
  return [
    peindre(`┌${"─".repeat(INTERIEUR_BOITE)}┐`),
    ...contenu.map(ligne),
    peindre(`└${"─".repeat(INTERIEUR_BOITE)}┘`),
  ];
}

/** Une salle sur le plan : son nom (deux lignes au plus) et son adresse, si elle n'est pas secrète. */
export function boiteSalle(ctx: Contexte, salle: Salle | undefined): Ligne[] {
  const peindre = salle ? ctx.palette.hex(salle.couleur) : ctx.palette.attenue;
  const texte = salle ? envelopper(nomPublic(salle), INTERIEUR_BOITE) : [];
  const nom = texte.length > 2 ? [tronquer(texte.join(" "), INTERIEUR_BOITE)] : texte;
  const chemin = salle && !salle.secrete ? ctx.palette.attenue(`/salle/${salle.id}`) : "";
  const contenu = [...nom.map((l) => peindre(l)), "", "", ""].slice(0, 2);
  return boite(peindre, [...contenu, chemin]);
}

export function planRotonde(ctx: Contexte, salles: Salle[]): Ligne[] {
  const salle = (id: string) =>
    boiteSalle(
      ctx,
      salles.find((s) => s.id === id),
    );
  const d = DISPOSITION_PLAN;
  const roulette = boite(ctx.palette.accent, [
    ctx.palette.accent("◎ ROULETTE"),
    ctx.palette.accent("CENTRALE"),
    ctx.palette.attenue("/?roulette"),
  ]);
  return [
    "",
    ...juxtaposer([{ colonne: 31, lignes: salle(d.haut) }]),
    ...juxtaposer([
      { colonne: 8, lignes: salle(d.hautGauche) },
      { colonne: 54, lignes: salle(d.hautDroite) },
    ]),
    ...juxtaposer([
      { colonne: 0, lignes: salle(d.gauche) },
      { colonne: 31, lignes: roulette },
      { colonne: 62, lignes: salle(d.droite) },
    ]),
    ...juxtaposer([
      { colonne: 8, lignes: salle(d.basGauche) },
      { colonne: 54, lignes: salle(d.basDroite) },
    ]),
    centrer("▲", COLONNES).trimEnd(),
    centrer(ctx.palette.gras("ENTRÉE · vous êtes ici"), COLONNES).trimEnd(),
  ];
}

// ─── Accueil (le hall : /) ──────────────────────────────────────────────────

/**
 * `empreinteManette` : SHA-256 du script /manette.sh servi pour ce site.
 * Absente (URL du site non admise dans un script), le bloc manette n'est pas affiché.
 */
export function ecranAccueil(ctx: Contexte, salles: Salle[], empreinteManette?: string): string {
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
    ...titreSection(ctx, "LA ROTONDE"),
    ...planRotonde(ctx, salles),
    ...titreSection(ctx, "COMMANDES"),
    ...blocCommandes(ctx, [
      [lien(ctx, "/salle/espace"), "visiter une salle"],
      [lien(ctx, "/salle/espace?oeuvre=trou-noir-2019"), "lire une œuvre et sa carte"],
      [lien(ctx, "/?roulette"), "lancer la roulette (animée, ≈ 6 s)"],
      [lien(ctx, "/?roulette=espace"), "parier sur une salle (ici Espace)"],
      [`curl -sL -d pari=espace ${ctx.base}`, "tirage direct, roue figée"],
      [lien(ctx, "/?nocolor"), "tout écran sans couleurs"],
    ]),
    "",
    ...paragraphe(
      "Paris : planete, espace, mobilite, numerique, societe, loisirs ou zero. " +
        "Signez le tirage direct avec -d pseudo=moi.",
      ctx.palette.attenue,
    ),
    ...(empreinteManette ? blocManette(ctx, empreinteManette) : []),
    "",
    MARGE + ctx.palette.attenue("Dans un navigateur, les mêmes adresses ouvrent le musée en 3D."),
    "",
  ]);
}

// ─── Salle ──────────────────────────────────────────────────────────────────

/** Adresse d'une œuvre : sa salle, ouverte sur elle (même lien que le site 3D). */
export const cheminOeuvre = (oeuvre: Oeuvre): string =>
  `/salle/${oeuvre.salle}?oeuvre=${oeuvre.id}`;

/**
 * Commande pour lire l'œuvre, alignée sous son titre : sur une ligne si elle tient en
 * 80 colonnes, sinon sur deux (`curl -sLG … \` puis `-d oeuvre=…`), sinon le seul paramètre.
 */
const RETRAIT_OEUVRE = MARGE + " ".repeat(6);

function commandeOeuvre(ctx: Contexte, oeuvre: Oeuvre, forme: "auto" | "deux-lignes"): Ligne[] {
  const retrait = RETRAIT_OEUVRE;
  const commande = commandeCurl(ctx, cheminOeuvre(oeuvre), retrait.length, forme);
  if (commande === null) return [retrait + ctx.palette.attenue(`→ ?oeuvre=${oeuvre.id}`)];
  return (typeof commande === "string" ? [commande] : commande).map(
    (ligne) => retrait + ctx.palette.attenue(ligne),
  );
}

function ligneOeuvre(ctx: Contexte, oeuvre: Oeuvre, forme: "auto" | "deux-lignes"): Ligne[] {
  const statut = completer(LIBELLES_STATUT[oeuvre.statut], 9);
  const peindreStatut = oeuvre.statut === "reel" ? ctx.palette.succes : ctx.palette.accent;
  const titre = tronquer(oeuvre.titre, LARGEUR_TEXTE - 16);
  return [
    `${MARGE}${ctx.palette.gras(String(oeuvre.annee))}  ${peindreStatut(statut)} ${titre}`,
    ...commandeOeuvre(ctx, oeuvre, forme),
  ];
}

export function ecranSalle(ctx: Contexte, salle: Salle, oeuvres: Oeuvre[]): string {
  const [premiere] = oeuvres;
  // Une seule commande trop longue pour une ligne : toute la salle passe sur deux, pour l'alignement.
  const forme = oeuvres.every(
    (o) => typeof commandeCurl(ctx, cheminOeuvre(o), RETRAIT_OEUVRE.length) === "string",
  )
    ? "auto"
    : "deux-lignes";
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
    ...oeuvres.flatMap((oeuvre) => ligneOeuvre(ctx, oeuvre, forme)),
    ...etMaintenant(ctx, [
      ...(premiere ? [[cheminOeuvre(premiere), "commencer la visite"] as Lien] : []),
      ["/?roulette", "laisser la roulette choisir"],
      ["/", "retour à la rotonde"],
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

/** La carte de l'œuvre, et son illustration à droite (colonne 38). */
function carteEtIllustration(ctx: Contexte, oeuvre: Oeuvre, couleur?: string): Ligne[] {
  const peindre = couleur ? ctx.palette.hex(couleur) : ctx.palette.accent;
  const dessin = illustrationOeuvre(oeuvre.id, oeuvre.artefact).map((l) =>
    peindre(tronquer(l, COLONNES - 38)),
  );
  return juxtaposer([
    { colonne: 0, lignes: carteTcg(ctx, oeuvre) },
    { colonne: 38, lignes: dessin },
  ]);
}

/**
 * `/salle/<id>?oeuvre=<id>` : la fiche d'une œuvre. `voisines` (les œuvres de la salle, dans
 * l'ordre de visite) donne les liens vers la précédente et la suivante ; `question`, le bloc
 * « question de Fortuna » à placer sous la carte.
 */
export function ecranOeuvre(
  ctx: Contexte,
  oeuvre: Oeuvre,
  salle: Salle | undefined,
  voisines: Oeuvre[] = [],
  question: Ligne[] = [],
): string {
  const nomSalle = salle ? nomPublic(salle) : oeuvre.salle;
  const rang = voisines.findIndex((o) => o.id === oeuvre.id);
  const suivante = rang >= 0 ? voisines[rang + 1] : undefined;
  const precedente = rang > 0 ? voisines[rang - 1] : undefined;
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
    ...carteEtIllustration(ctx, oeuvre, salle?.couleur),
    ...question,
    ...etMaintenant(ctx, [
      ...(suivante ? [[cheminOeuvre(suivante), "œuvre suivante"] as Lien] : []),
      ...(precedente ? [[cheminOeuvre(precedente), "œuvre précédente"] as Lien] : []),
      [`/salle/${oeuvre.salle}`, `retour à la salle ${nomSalle}`],
      ["/", "retour à la rotonde"],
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
      ["/", "retour à la rotonde"],
      ["/?roulette", "laisser la roulette choisir"],
    ]),
  ]);
}
