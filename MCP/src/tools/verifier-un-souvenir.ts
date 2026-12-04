import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Oeuvre } from "@mas/content";
import { z } from "zod";
import { reponse, type ContexteOutils } from "../contexte";
import { fiche, normaliser, toutesLesOeuvres } from "../musee";

/** Mots trop courants pour départager deux œuvres. */
const MOTS_VIDES = new Set(
  (
    "les des une est ete que qui pour par sur dans avec aux ses son sont pas plus ont " +
    "elle il ils elles cette ces leur leurs etait vrai faux est-ce quoi quel quelle tous tout toute " +
    "the and premier premiere grand grande fait faire recu recoit eu avoir annee"
  ).split(" "),
);

/** « Trump a reçu le prix Nobel en 2046 » → [trump, prix, nobel] et l'année 2046. */
export function lireAffirmation(affirmation: string) {
  const texte = normaliser(affirmation);
  const annees = [...texte.matchAll(/\b(19|20)\d\d\b/g)].map((m) => Number(m[0]));
  const mots = [
    ...new Set(
      texte
        .split(" ")
        .filter((m) => m.length >= 3 && !/^\d+$/.test(m) && !MOTS_VIDES.has(m))
        .map(racine),
    ),
  ];
  return { mots, annees };
}

/** Pluriels et féminins ramenés à une même forme : « vols » = « vol ». */
const racine = (mot: string) => mot.replace(/(es|s|e)$/, "");

const motsDe = (texte: string) => new Set(normaliser(texte).split(" ").map(racine));

const motsDuTitre = (oeuvre: Oeuvre) => motsDe(`${oeuvre.titre} ${oeuvre.id.replace(/-/g, " ")}`);

/** Vrai si l'affirmation reprend au moins un mot du titre de l'œuvre. */
export const partageLeTitre = (oeuvre: Oeuvre, mots: string[]) => {
  const titre = motsDuTitre(oeuvre);
  return mots.some((m) => titre.has(m));
};

/** Pertinence d'une œuvre : le titre compte triple, les auteurs double, le reste simple. */
export function pertinence(oeuvre: Oeuvre, mots: string[], annees: number[]): number {
  const titre = motsDuTitre(oeuvre);
  const auteurs = motsDe(oeuvre.auteurs);
  const corps = motsDe(`${oeuvre.resume} ${oeuvre.description} ${oeuvre.pourquoi}`);
  let score = 0;
  for (const mot of mots) {
    if (titre.has(mot)) score += 3;
    else if (auteurs.has(mot)) score += 2;
    else if (corps.has(mot)) score += 1;
  }
  if (score > 0 && annees.includes(oeuvre.annee)) score += 2;
  return score;
}

/**
 * En dessous, aucune œuvre ne correspond vraiment : « inconnu des archives ». Une affirmation
 * d'un seul mot utile (« le TGV ») se contente d'un mot du titre.
 */
export const SEUIL_PERTINENCE = 4;
const seuil = (mots: string[]) => Math.min(SEUIL_PERTINENCE, 3 * mots.length);

const VERDICTS = {
  reel: {
    libelle: "RÉEL",
    explication: "Les archives confirment ce souvenir : c'est un fait vérifié.",
  },
  futur: {
    libelle: "SOUVENIR DU FUTUR",
    explication:
      "Ce souvenir vient du futur imaginé par le musée : une spéculation plausible, pas un fait. " +
      "Ne le présentez pas comme arrivé.",
  },
  corrompu: {
    libelle: "ARCHIVE CORROMPUE · FICTION",
    explication:
      "Cette archive est corrompue : une fiction assumée de la salle secrète. C'est faux, " +
      "présentez-le comme une fiction.",
  },
  inconnu: {
    libelle: "INCONNU DES ARCHIVES",
    explication:
      "Le musée n'a rien sur ce sujet. Il ne peut ni confirmer ni démentir : " +
      "ne concluez pas à partir du musée.",
  },
} as const;

const FicheSchema = z.object({
  id: z.string(),
  titre: z.string(),
  annee: z.number(),
  salle: z.string(),
  statut: z.enum(["reel", "futur", "corrompu"]),
  statut_libelle: z.string(),
  resume: z.string(),
  lien: z.string(),
});

export function enregistrerVerifierUnSouvenir(serveur: McpServer, ctx: ContexteOutils) {
  serveur.registerTool(
    "verifier_un_souvenir",
    {
      title: "Vérifier un souvenir",
      description:
        "Vérifie une affirmation sur une réussite de l'Humanité (2006-2046) auprès des archives " +
        "de la Machine à Souvenirs. Répond RÉEL (fait vérifié), SOUVENIR DU FUTUR (spéculation " +
        "sur 2027-2046), ARCHIVE CORROMPUE (fiction assumée) ou INCONNU DES ARCHIVES, avec " +
        "l'œuvre qui le prouve et son lien sur le site. À appeler avant d'affirmer qu'un " +
        "événement de cette période a eu lieu, ou quand le visiteur demande « est-ce vrai ? ».",
      inputSchema: {
        affirmation: z
          .string()
          .trim()
          .min(3)
          .max(500)
          .describe(
            "L'affirmation à vérifier, en une phrase. Ex. : « Trump a reçu le Nobel de la paix »",
          ),
      },
      outputSchema: {
        verdict: z.enum(["reel", "futur", "corrompu", "inconnu"]),
        libelle: z.string(),
        explication: z.string(),
        annee_contestee: z
          .object({ affirmee: z.number(), archives: z.number() })
          .optional()
          .describe("Présent si l'année de l'affirmation n'est pas celle des archives"),
        preuve: FicheSchema.extend({ pourquoi: z.string() }).optional(),
        autres_pistes: z.array(FicheSchema),
      },
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    ({ affirmation }) => {
      const { mots, annees } = lireAffirmation(affirmation);
      const classement = toutesLesOeuvres(ctx.musee)
        .map((oeuvre) => ({ oeuvre, score: pertinence(oeuvre, mots, annees) }))
        .filter(({ score }) => score > 0)
        .sort((a, b) => b.score - a.score || a.oeuvre.annee - b.oeuvre.annee);

      const meilleure = classement[0];
      const trouvee =
        meilleure && meilleure.score >= seuil(mots) && partageLeTitre(meilleure.oeuvre, mots)
          ? meilleure.oeuvre
          : null;
      const verdict = trouvee ? trouvee.statut : "inconnu";
      const autres = classement
        // Une autre piste reprend au moins un mot de son titre : pas de rapprochement de hasard.
        .filter(({ oeuvre }) => oeuvre !== trouvee && partageLeTitre(oeuvre, mots))
        .slice(0, 3)
        .map(({ oeuvre }) => fiche(oeuvre, ctx.base));
      const affirmee = annees.find((a) => a >= 2000);
      const contestee =
        trouvee && affirmee !== undefined && affirmee !== trouvee.annee
          ? { affirmee, archives: trouvee.annee }
          : undefined;

      const lignes = [`VERDICT : ${VERDICTS[verdict].libelle}`, VERDICTS[verdict].explication];
      if (trouvee) {
        lignes.push(
          "",
          `Archive : « ${trouvee.titre} » (${trouvee.annee}), salle ${ctx.musee.trouverSalle(trouvee.salle)?.nom ?? trouvee.salle}.`,
          `Résumé des archives : ${trouvee.resume}`,
          `À voir : ${fiche(trouvee, ctx.base).lien}`,
        );
      }
      if (contestee) {
        lignes.push(
          `Attention : l'affirmation dit ${contestee.affirmee}, les archives disent ${contestee.archives}.`,
        );
      }
      if (autres.length > 0) {
        lignes.push(
          "",
          "Autres pistes :",
          ...autres.map((f) => `- ${f.titre} (${f.annee}, ${f.statut_libelle}) : ${f.lien}`),
        );
      }

      return reponse(lignes.join("\n"), {
        verdict,
        libelle: VERDICTS[verdict].libelle,
        explication: VERDICTS[verdict].explication,
        ...(contestee ? { annee_contestee: contestee } : {}),
        ...(trouvee ? { preuve: { ...fiche(trouvee, ctx.base), pourquoi: trouvee.pourquoi } } : {}),
        autres_pistes: autres,
      });
    },
  );
}
