import { describe, expect, it, vi } from "vitest";
import { seqRng } from "@mas/core";
import {
  creerCroupiereLocale,
  type ContenuSalle,
  type Croupiere,
  type QuestionDeRetour,
} from "@mas/core/fortuna";
import type { Session } from "../models";
import { contenuSalle, creerFortunaService, creerReserveQuestions } from "./fortuna.service";
import { museeService, type MuseeService } from "./musee.service";

const session = (): Session => ({ id: "s", creeeLe: 0 });

const question = (salleId: string, texte = "Qu'avez-vous retenu ?"): QuestionDeRetour => ({
  salleId,
  question: texte,
  grille: ["2021"],
  oeuvres: ["jwst-2021"],
  source: "local",
});

/** Croupière qui numérote ses questions, pour suivre la réserve. */
function croupiereNumerotee(): Croupiere & { appels: number } {
  const c = {
    appels: 0,
    genererQuestion: async (salle: ContenuSalle) => {
      c.appels += 1;
      return question(salle.id, `Question n°${c.appels}`);
    },
    evaluer: vi.fn(),
  };
  return c;
}

describe("contenuSalle", () => {
  it("donne le contenu textuel d'une salle, ou rien", () => {
    const espace = contenuSalle(museeService, "espace")!;
    expect(espace.nom).toBe("Espace");
    expect(espace.oeuvres.map((o) => o.id)).toContain("jwst-2021");
    expect(contenuSalle(museeService, "nope")).toBeUndefined();
  });
});

describe("réserve de questions", () => {
  const espace = contenuSalle(museeService, "espace")!;

  it("sans réserve : attend la génération, et en prépare une autre", async () => {
    const c = croupiereNumerotee();
    const reserve = creerReserveQuestions(c);
    const q = await reserve.prendre(espace);
    await reserve.attendre();
    expect(q.question).toBe("Question n°2");
    expect(reserve.taille("espace")).toBe(1);
  });

  it("avec réserve : sert tout de suite la question préparée", async () => {
    const c = croupiereNumerotee();
    const reserve = creerReserveQuestions(c);
    await reserve.prendre(espace);
    await reserve.attendre();
    expect((await reserve.prendre(espace)).question).toBe("Question n°1");
  });

  it("ne dépasse pas sa taille, et ignore les erreurs de préparation", async () => {
    const c = croupiereNumerotee();
    const reserve = creerReserveQuestions(c, 1);
    await Promise.all([reserve.prendre(espace), reserve.prendre(espace)]);
    await reserve.attendre();
    expect(reserve.taille("espace")).toBe(1);

    const enPanne = creerReserveQuestions({
      genererQuestion: () => Promise.reject(new Error("panne")),
      evaluer: vi.fn(),
    });
    await expect(enPanne.prendre(espace)).rejects.toThrow("panne");
    await enPanne.attendre();
    expect(enPanne.taille("espace")).toBe(0);
  });
});

describe("service Fortuna", () => {
  const nouveau = (croupiere: Croupiere = creerCroupiereLocale(seqRng([0, 1]))) =>
    creerFortunaService(croupiere, museeService, () => 42);

  it("boucle complète : entrer, sortir, question, réponse, historique", async () => {
    const fortuna = nouveau();
    const s = session();
    expect(fortuna.entrer(s, "espace")).toBe(true);
    const q = await fortuna.sortir(s);
    expect(q).toMatchObject({ salleId: "espace", nomSalle: "Espace" });
    expect(q).not.toHaveProperty("grille");
    expect(fortuna.question(s)).toEqual(q);

    const r = await fortuna.repondre(s, "  en 2021  ");
    expect(r).toMatchObject({ type: "verdict", verdict: { verdict: "juste" } });
    expect(s.visite?.historique).toEqual([
      { salleId: "espace", reponse: "en 2021", verdict: "juste", le: 42 },
    ]);
  });

  it("refuse une salle inconnue", () => {
    expect(nouveau().entrer(session(), "nope")).toBe(false);
  });

  it("sortir sans être entré : la question en attente (ou rien)", async () => {
    const fortuna = nouveau();
    const s = session();
    expect(await fortuna.sortir(s)).toBeNull();
    fortuna.entrer(s, "espace");
    const q = await fortuna.sortir(s);
    expect(await fortuna.sortir(s)).toEqual(q);
  });

  it("relancer la roulette n'efface pas la question en attente", async () => {
    const fortuna = nouveau();
    const s = session();
    fortuna.entrer(s, "espace");
    await fortuna.sortir(s);
    fortuna.noterTirage(s, "planete");
    expect(s.visite?.lieu).toEqual({ type: "roulette", salleTiree: "planete" });
    expect(fortuna.question(s)?.salleId).toBe("espace");
  });

  it("un tirage noté pendant la visite d'une salle est sans effet", () => {
    const fortuna = nouveau();
    const s = session();
    fortuna.entrer(s, "espace");
    fortuna.noterTirage(s, "planete");
    expect(s.visite?.lieu).toEqual({ type: "salle", salleId: "espace" });
  });

  it("ne pose pas la question si le visiteur est reparti pendant la génération", async () => {
    let liberer: (q: QuestionDeRetour) => void = () => undefined;
    const lente: Croupiere = {
      genererQuestion: () => new Promise((r) => (liberer = r)),
      evaluer: vi.fn(),
    };
    const fortuna = nouveau(lente);
    const s = session();
    fortuna.entrer(s, "espace");
    const enCours = fortuna.sortir(s);
    fortuna.entrer(s, "planete");
    liberer(question("espace"));
    expect(await enCours).toBeNull();
    expect(s.visite?.question).toBeNull();
  });

  it("réponse refusée avant tout appel à l'IA", async () => {
    const evaluer = vi.fn();
    const fortuna = nouveau({ ...creerCroupiereLocale(seqRng([0])), evaluer });
    const s = session();
    fortuna.entrer(s, "espace");
    await fortuna.sortir(s);
    expect(await fortuna.repondre(s, "   ")).toMatchObject({ type: "refus", erreur: "vide" });
    expect(await fortuna.repondre(s, "x".repeat(501))).toMatchObject({ erreur: "trop_longue" });
    expect(evaluer).not.toHaveBeenCalled();
  });

  it("sans question en attente, ou si la salle a disparu du catalogue", async () => {
    const fortuna = nouveau();
    expect(await fortuna.repondre(session(), "x")).toEqual({ type: "sans_question" });

    const sansSalle: MuseeService = { ...museeService, trouverSalle: () => undefined };
    const s = session();
    s.visite = {
      lieu: { type: "hall" },
      derniereSalleQuittee: "espace",
      question: question("espace"),
      historique: [],
    };
    const f2 = creerFortunaService(creerCroupiereLocale(seqRng([0])), sansSalle, () => 0);
    expect(await f2.repondre(s, "x")).toEqual({ type: "sans_question" });
    expect(f2.question(s)).toBeNull();
  });

  it("salle quittée disparue du catalogue : pas de question", async () => {
    const musee: MuseeService = {
      ...museeService,
      trouverSalle: (id) => (id === "espace" ? museeService.trouverSalle(id) : undefined),
    };
    const fortuna = creerFortunaService(creerCroupiereLocale(seqRng([0])), musee, () => 0);
    const s = session();
    fortuna.entrer(s, "espace");
    musee.trouverSalle = () => undefined;
    expect(await fortuna.sortir(s)).toBeNull();
  });

  it("une erreur inattendue n'est pas masquée", () => {
    const fortuna = nouveau();
    const s = session();
    Object.defineProperty(s, "visite", {
      get: () => {
        throw new TypeError("état corrompu");
      },
    });
    expect(() => fortuna.noterTirage(s, "espace")).toThrow(TypeError);
  });
});
