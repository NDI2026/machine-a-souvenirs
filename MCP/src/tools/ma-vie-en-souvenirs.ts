import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Oeuvre } from "@mas/content";
import { z } from "zod";
import { erreur, reponse, type ContexteOutils } from "../contexte";
import { fiche, liens, toutesLesOeuvres } from "../musee";

/** Les salles qu'un visiteur peut choisir (la salle secrète ne raconte que des fictions). */
const SALLES_PUBLIQUES = [
  "planete",
  "espace",
  "mobilite",
  "numerique",
  "societe",
  "loisirs",
] as const;

export const ANNEE_MIN = 1900;
export const ANNEE_MAX = 2046;

type Temps = "passe" | "present" | "futur";

/** Une phrase par étape, accordée au temps : « vous aviez », « vous avez », « vous aurez ». */
export function phrase(oeuvre: Oeuvre, age: number, temps: Temps): string {
  const ans = age <= 1 ? `${age} an` : `${age} ans`;
  const quoi = `${oeuvre.titre} (${oeuvre.annee}${oeuvre.statut === "futur" ? ", souvenir du futur" : ""})`;
  if (age === 0) return `L'année de votre naissance : ${quoi}.`;
  if (temps === "passe") return `Vous aviez ${ans} : ${quoi}.`;
  if (temps === "present") return `Cette année, à ${ans} : ${quoi}.`;
  return `Vous aurez ${ans} : ${quoi}.`;
}

const EtapeSchema = z.object({
  annee: z.number(),
  age: z.number(),
  temps: z.enum(["passe", "present", "futur"]),
  phrase: z.string(),
  oeuvre: z.object({
    id: z.string(),
    titre: z.string(),
    salle: z.string(),
    statut: z.enum(["reel", "futur", "corrompu"]),
    resume: z.string(),
    lien: z.string(),
  }),
});

export function enregistrerMaVieEnSouvenirs(serveur: McpServer, ctx: ContexteOutils) {
  serveur.registerTool(
    "ma_vie_en_souvenirs",
    {
      title: "Ma vie en souvenirs",
      description:
        "Raconte la vie du visiteur à travers les réussites de l'Humanité exposées au musée " +
        "(2006-2046) : à quel âge il a vécu chacune, et quel âge il aura pour les souvenirs du " +
        "futur. Chaque étape a son lien vers le site, et la frise se termine sur la salle de sa " +
        "vie, à visiter. À appeler quand le visiteur donne son année de naissance, demande une " +
        "visite personnalisée ou « ce que le musée dit de moi ». L'année n'est pas conservée.",
      inputSchema: {
        naissance: z
          .number()
          .int()
          .min(ANNEE_MIN)
          .max(ANNEE_MAX)
          .describe("Année de naissance du visiteur, ex. 2007"),
        interets: z
          .array(z.enum(SALLES_PUBLIQUES))
          .max(SALLES_PUBLIQUES.length)
          .optional()
          .describe(
            "Facultatif : ne garder que ces salles (planete, espace, mobilite, numerique, societe, loisirs)",
          ),
      },
      outputSchema: {
        naissance: z.number(),
        etapes: z.array(EtapeSchema),
        deja_la: z
          .number()
          .describe("Œuvres du musée antérieures à la naissance du visiteur (non listées)"),
        salle_de_votre_vie: z
          .object({ id: z.string(), nom: z.string(), etapes: z.number(), lien: z.string() })
          .optional(),
      },
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    ({ naissance, interets }) => {
      const anneeCourante = new Date(ctx.maintenant()).getUTCFullYear();
      const choisies = interets && interets.length > 0 ? new Set<string>(interets) : null;
      // Les fictions de la salle secrète ne racontent pas une vie : seulement le réel et le futur.
      const exposees = toutesLesOeuvres(ctx.musee)
        .filter((o) => o.statut !== "corrompu" && (!choisies || choisies.has(o.salle)))
        .sort((a, b) => a.annee - b.annee || a.titre.localeCompare(b.titre));
      const vecues = exposees.filter((o) => o.annee >= naissance);
      if (vecues.length === 0) {
        return erreur(
          naissance > ANNEE_MAX
            ? `Le musée s'arrête en ${ANNEE_MAX}.`
            : "Aucune œuvre de ces salles après cette année de naissance : essayez sans « interets ».",
        );
      }

      const etapes = vecues.map((o) => {
        const age = o.annee - naissance;
        const temps: Temps =
          o.annee < anneeCourante ? "passe" : o.annee === anneeCourante ? "present" : "futur";
        const { id, titre, salle, statut, resume, lien } = fiche(o, ctx.base);
        return {
          annee: o.annee,
          age,
          temps,
          phrase: phrase(o, age, temps),
          oeuvre: { id, titre, salle, statut, resume, lien },
        };
      });

      const compte = new Map<string, number>();
      for (const e of etapes) compte.set(e.oeuvre.salle, (compte.get(e.oeuvre.salle) ?? 0) + 1);
      const [idSalle, nombre] = [...compte].sort((a, b) => b[1] - a[1])[0]!;
      const salle = ctx.musee.trouverSalle(idSalle);
      const salleDeVotreVie = salle
        ? { id: salle.id, nom: salle.nom, etapes: nombre, lien: liens(ctx.base).salle(salle.id) }
        : undefined;
      const dejaLa = exposees.length - vecues.length;

      const lignes = [
        `VOTRE VIE EN SOUVENIRS · né·e en ${naissance}`,
        ...(dejaLa > 0
          ? [
              `(${dejaLa} réussite${dejaLa > 1 ? "s" : ""} du musée vous attendai${dejaLa > 1 ? "ent" : "t"} déjà.)`,
            ]
          : []),
        "",
        ...etapes.flatMap((e, i) => [
          ...(e.temps !== "passe" && (i === 0 || etapes[i - 1]!.temps === "passe")
            ? ["— Et demain, si les souvenirs du futur disent vrai —"]
            : []),
          `${e.annee} · ${e.phrase}  ${e.oeuvre.lien}`,
        ]),
        ...(salleDeVotreVie
          ? [
              "",
              `La salle de votre vie : ${salleDeVotreVie.nom} (${nombre} étape${nombre > 1 ? "s" : ""}). Visitez-la : ${salleDeVotreVie.lien}`,
            ]
          : []),
      ];
      return reponse(lignes.join("\n"), {
        naissance,
        etapes,
        deja_la: dejaLa,
        ...(salleDeVotreVie ? { salle_de_votre_vie: salleDeVotreVie } : {}),
      });
    },
  );
}
