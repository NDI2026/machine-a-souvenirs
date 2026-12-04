import { randomInt } from "node:crypto";
import type { Context, Next } from "hono";
import { streamText } from "hono/streaming";
import type { Oeuvre, Salle } from "@mas/content";
import { creerCryptoRng } from "@mas/core";
import { creerPalette } from "@mas/core/ascii";
import type { MuseeService } from "../../services/musee.service";
import { veutDuTexte } from "../middlewares/detection-client.middleware";
import type { Contexte, EnvTerminal, OptionsTerminal } from "../models/terminal.model";
import {
  animerOracle,
  animerRouletteEtSalle,
  animerValidationRoulette,
  type FluxTexte,
} from "../services/animations.service";
import {
  ecranAccueil,
  ecranIntrouvable,
  ecranOeuvre,
  ecranPlan,
  ecranRejouer,
  ecranRejouerSansSalle,
  ecranSalle,
  ecranValider,
} from "../services/ecrans.service";
import { creerQuizIaStatique, normaliserTexte, type QuestionIa } from "../services/quiz-ia.service";

interface EtatClientTerminal {
  derniereSalleId?: string;
  derniereQuestion?: QuestionIa;
  autoriseRoulette: boolean;
}

/** Retire les « / » finaux (sans regex, pour éviter tout retour arrière coûteux). */
function sansBarreFinale(url: string): string {
  let fin = url.length;
  while (fin > 0 && url[fin - 1] === "/") fin--;
  return url.slice(0, fin);
}

function decodeParam(valeur: string | undefined): string {
  if (!valeur) return "";
  try {
    return decodeURIComponent(valeur);
  } catch {
    return valeur;
  }
}

function trouverSalleFlexible(musee: MuseeService, brut: string): Salle | undefined {
  const propre = decodeParam(brut).trim();
  if (!propre) return undefined;
  const directe = musee.trouverSalle(propre);
  if (directe) return directe;
  const cible = normaliserTexte(propre);
  return musee
    .listerSalles()
    .find((s) => normaliserTexte(s.id) === cible || normaliserTexte(s.nom) === cible);
}

function trouverOeuvreDansSalle(
  musee: MuseeService,
  salle: Salle,
  brut: string,
): Oeuvre | undefined {
  const propre = decodeParam(brut).trim();
  if (!propre) return undefined;
  const cible = normaliserTexte(propre);
  return musee
    .oeuvresDeSalle(salle.id)
    .find(
      (o) =>
        o.id === propre || normaliserTexte(o.id) === cible || normaliserTexte(o.titre) === cible,
    );
}

async function extraireReponse(c: Context<EnvTerminal>): Promise<string | undefined> {
  const queryRep = c.req.query("reponse");
  if (queryRep !== undefined) return queryRep;
  if (c.req.method !== "POST") return undefined;

  const contentType = c.req.header("content-type") ?? "";
  if (contentType.includes("application/json")) {
    try {
      const corps = (await c.req.json()) as { reponse?: unknown };
      return typeof corps.reponse === "string" ? corps.reponse : undefined;
    } catch {
      return undefined;
    }
  }
  try {
    const form = await c.req.parseBody();
    return typeof form.reponse === "string" ? form.reponse : undefined;
  } catch {
    return undefined;
  }
}

function preparerStreaming(c: Context): void {
  c.header("Content-Encoding", "identity");
  c.header("Cache-Control", "no-cache, no-transform");
  c.header("X-Accel-Buffering", "no");
}

function diffuserAnimation(c: Context, action: (stream: FluxTexte) => Promise<void>) {
  preparerStreaming(c);
  return streamText(c, async (stream) => {
    await stream.write("\x1b[?25l");
    try {
      await action(stream);
    } finally {
      await stream.write("\x1b[?25h");
    }
  });
}

/**
 * Version terminal du musée (défi « curl-moi ça »).
 * Chaque action de page laisse passer les navigateurs (`next()` → front 3D)
 * et répond en texte aux clients en ligne de commande.
 */
export function creerPagesController(musee: MuseeService, options: OptionsTerminal = {}) {
  const rng = options.rng ?? creerCryptoRng(randomInt);
  const quizIa = options.quizIa ?? creerQuizIaStatique();
  const etatsClients = new Map<string, EtatClientTerminal>();

  const getEtatClient = (c: Context): EtatClientTerminal => {
    const cle =
      c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ||
      c.req.header("x-real-ip")?.trim() ||
      "local";
    let etat = etatsClients.get(cle);
    if (!etat) {
      etat = { autoriseRoulette: true };
      etatsClients.set(cle, etat);
    }
    return etat;
  };

  const contexte = (c: Context): Contexte => {
    const url = new URL(c.req.url);
    return {
      // Une variable PUBLIC_URL vide compte comme absente.
      base: sansBarreFinale(options.urlPublique?.trim() ? options.urlPublique : url.origin),
      palette: creerPalette(!url.searchParams.has("nocolor")),
    };
  };

  const introuvableEnTexte = (c: Context) => c.text(ecranIntrouvable(contexte(c), c.req.path), 404);

  /** Rendu d'une page statique : `null` signifie « ce contenu n'existe pas ». */
  const page =
    (rendre: (ctx: Contexte, c: Context<EnvTerminal>) => string | null) =>
    async (c: Context<EnvTerminal>, next: Next) => {
      if (!c.var.terminal) return next();
      const texte = rendre(contexte(c), c);
      return texte === null ? introuvableEnTexte(c) : c.text(texte);
    };

  const memoriserSalle = (etat: EtatClientTerminal, salle: Salle) => {
    etat.derniereSalleId = salle.id;
    etat.derniereQuestion = undefined;
    etat.autoriseRoulette = false;
  };

  const lancerValidationReponse = (
    c: Context<EnvTerminal>,
    ctx: Contexte,
    etat: EtatClientTerminal,
    salle: Salle,
    reponse: string,
  ) => {
    const questionCourante =
      etat.derniereQuestion?.salleId === salle.id ? etat.derniereQuestion : undefined;

    return diffuserAnimation(c, async (stream) => {
      await animerOracle(
        stream,
        ctx,
        "ORACLE MÉMORIEL · CONTRÔLE IA",
        `Salle : ${salle.nom} · Réponse : « ${reponse || "(vide)"} »`,
        [
          { texte: "Analyse lexicale", pct: 25 },
          { texte: "Lecture des archives", pct: 55 },
          { texte: "Contrôle sémantique", pct: 85 },
          { texte: "Verdict prêt", pct: 100 },
        ],
      );

      const resultat = await quizIa.verifierReponse(salle, questionCourante?.id, reponse);
      if (!resultat.valide) {
        await stream.write("\x1b[2J\x1b[H");
        await stream.write(ecranValider(ctx, salle, resultat, questionCourante));
        return;
      }

      etat.autoriseRoulette = true;
      await animerValidationRoulette(stream, ctx);
      await stream.write("\n\x1b[2J\x1b[H");
      await animerRouletteEtSalle(stream, ctx, musee, rng, (gagnante) =>
        memoriserSalle(etat, gagnante),
      );
    });
  };

  return {
    /** GET / */
    accueil: page((ctx) => ecranAccueil(ctx)),

    /** GET /plan */
    plan: page((ctx) => ecranPlan(ctx, musee.listerSalles())),

    /** GET /salle/:nom */
    salle: page((ctx, c) => {
      const salle = trouverSalleFlexible(musee, String(c.req.param("nom")));
      if (!salle) return null;
      const etat = getEtatClient(c);
      etat.derniereSalleId = salle.id;
      etat.derniereQuestion = undefined;
      return ecranSalle(ctx, salle, musee.oeuvresDeSalle(salle.id));
    }),

    /** GET /salle/:nom/:oeuvre */
    oeuvre: page((ctx, c) => {
      const salle = trouverSalleFlexible(musee, String(c.req.param("nom")));
      if (!salle) return null;
      const oeuvre = trouverOeuvreDansSalle(musee, salle, String(c.req.param("oeuvre")));
      if (!oeuvre) return null;
      getEtatClient(c).derniereSalleId = salle.id;
      return ecranOeuvre(ctx, oeuvre, salle);
    }),

    /** GET|POST /rejouer et /rejouer/:nom */
    rejouer: async (c: Context<EnvTerminal>, next: Next) => {
      if (!c.var.terminal) return next();

      const ctx = contexte(c);
      const etat = getEtatClient(c);
      const cibleSalleId = c.req.param("nom") ?? c.req.query("salle") ?? etat.derniereSalleId;
      if (!cibleSalleId) return c.text(ecranRejouerSansSalle(ctx));

      const salle = trouverSalleFlexible(musee, cibleSalleId);
      if (!salle) return introuvableEnTexte(c);

      etat.derniereSalleId = salle.id;
      const reponse = await extraireReponse(c);
      if (reponse !== undefined) {
        return lancerValidationReponse(c, ctx, etat, salle, reponse);
      }

      const question = await quizIa.genererQuestion(salle, musee.oeuvresDeSalle(salle.id));
      etat.derniereQuestion = question;

      return diffuserAnimation(c, async (stream) => {
        await animerOracle(
          stream,
          ctx,
          "ORACLE MÉMORIEL · QUESTION IA",
          `Analyse de votre visite : salle ${salle.nom}`,
          [
            { texte: "Connexion à l'IA", pct: 25 },
            { texte: "Scan des souvenirs", pct: 60 },
            { texte: "Question générée", pct: 100 },
          ],
        );
        await stream.write("\x1b[2J\x1b[H");
        await stream.write(ecranRejouer(ctx, salle, question));
      });
    },

    /** GET /valider/:nom?reponse=... (alias conservé vers la validation IA) */
    valider: async (c: Context<EnvTerminal>, next: Next) => {
      if (!c.var.terminal) return next();

      const ctx = contexte(c);
      const etat = getEtatClient(c);
      const salle = trouverSalleFlexible(musee, String(c.req.param("nom")));
      if (!salle) return introuvableEnTexte(c);

      etat.derniereSalleId = salle.id;
      return lancerValidationReponse(c, ctx, etat, salle, c.req.query("reponse") ?? "");
    },

    /** GET /jouer */
    jouer: async (c: Context<EnvTerminal>, next: Next) => {
      if (!c.var.terminal) return next();
      const ctx = contexte(c);
      const etat = getEtatClient(c);
      return diffuserAnimation(c, (stream) =>
        animerRouletteEtSalle(stream, ctx, musee, rng, (gagnante) =>
          memoriserSalle(etat, gagnante),
        ),
      );
    },

    /** Toute route inconnue : 404 en texte pour curl, 404 simple sinon. */
    introuvable: (c: Context) =>
      veutDuTexte(c.req.header("user-agent"), c.req.header("accept"))
        ? introuvableEnTexte(c)
        : c.text("404 Not Found", 404),
  };
}

export type PagesController = ReturnType<typeof creerPagesController>;
