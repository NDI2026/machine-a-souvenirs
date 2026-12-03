import type { Salle } from "@mas/content";
import { cadre, centrer, COLONNES, completer, envelopper, largeur } from "@mas/core/ascii";
import type { Contexte } from "../models/terminal.model";

/**
 * Écrans de la version terminal. Fonctions pures : données du musée → texte de 80 colonnes.
 * Même contenu que le site 3D, autre présentation.
 */

const MARGE = "  ";
const LARGEUR_TEXTE = COLONNES - MARGE.length * 2;

type Ligne = string;

/** Texte enveloppé à la largeur utile. */
function paragraphe(texte: string): Ligne[] {
  return envelopper(texte, LARGEUR_TEXTE).map((ligne) => MARGE + ligne);
}

function titreSection(ctx: Contexte, titre: string): Ligne[] {
  return [
    "",
    MARGE + ctx.palette.accent(titre),
    MARGE + ctx.palette.attenue("─".repeat(LARGEUR_TEXTE)),
  ];
}

type Lien = [commande: string, description: string];

/**
 * Commandes à copier, alignées en colonne. Si une description ne tient pas à droite
 * de sa commande sur 80 colonnes, elle passe au-dessus.
 */
function blocCommandes(ctx: Contexte, liens: Lien[]): Ligne[] {
  const colonne = Math.max(...liens.map(([cmd]) => largeur(cmd)));
  return liens.flatMap(([cmd, description]) => {
    const peinte = ctx.palette.succes(cmd);
    if (largeur(MARGE) + colonne + 2 + largeur(description) <= COLONNES) {
      return [`${MARGE}${completer(peinte, colonne)}  ${ctx.palette.attenue(description)}`];
    }
    return [MARGE + ctx.palette.attenue(description), `${MARGE}  ${peinte}`];
  });
}

function curl(ctx: Contexte, chemin: string): string {
  return `curl -sL ${ctx.base}${chemin}`;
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

export function ecranAccueil(ctx: Contexte, salles: Salle[]): string {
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
      [curl(ctx, "/oeuvre/jwst-2021"), "lire une œuvre et sa carte"],
      [`${curl(ctx, "/")}?nocolor`, "tout écran sans couleurs"],
    ]),
    "",
    MARGE + ctx.palette.attenue("Dans un navigateur, la même adresse ouvre le musée en 3D."),
    "",
  ]);
}
