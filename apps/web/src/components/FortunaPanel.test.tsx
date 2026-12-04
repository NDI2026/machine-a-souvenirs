import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { QuestionDeRetour, ResultatReponse, Verdict } from "../api";
import { terminerPromesses } from "../test/fixtures";
import { FortunaPanel, LIBELLES_VERDICT, urlOeuvre, useQuestionDeRetour } from "./FortunaPanel";

const QUESTION: QuestionDeRetour = {
  salleId: "espace",
  nomSalle: "Espace",
  question: "En quelle année le télescope James Webb a-t-il été lancé ?",
  oeuvres: [{ id: "jwst-2021", titre: "Le télescope James Webb" }],
};

const verdict = (v: Partial<Verdict> = {}): ResultatReponse => ({
  type: "verdict",
  verdict: {
    verdict: "partiel",
    points_couverts: ["un télescope spatial"],
    points_manquants: ["lancé en 2021"],
    feedback: "Presque : il manque l'année.",
    oeuvre_a_revoir: "jwst-2021",
    source: "ia",
    ...v,
  },
});

function afficher(repondre = vi.fn<(t: string) => Promise<ResultatReponse>>()) {
  render(<FortunaPanel question={QUESTION} repondre={repondre} />);
  return repondre;
}

const saisie = () => screen.getByLabelText<HTMLTextAreaElement>("Votre réponse");
const taper = (texte: string) => fireEvent.change(saisie(), { target: { value: texte } });
const envoyer = () => fireEvent.click(screen.getByRole("button", { name: /Envoyer|Réessayer/ }));
const retour = () => document.querySelector(".fortuna__retour")!;

describe("FortunaPanel", () => {
  it("affiche la question de la salle quittée, avec un champ libellé et un compteur", () => {
    afficher();
    expect(screen.getByRole("heading", { level: 2, name: QUESTION.question })).toBeTruthy();
    expect(screen.getByText(/retour de la salle Espace/)).toBeTruthy();
    expect(screen.getByText("0 / 500 caractères")).toBeTruthy();
    taper("🚀 en 2021");
    expect(screen.getByText("9 / 500 caractères")).toBeTruthy();
    expect(saisie().getAttribute("aria-describedby")).toMatch(/compteur/);
  });

  it("dit que répondre n'est pas obligatoire", () => {
    afficher();
    expect(screen.getByText(/rien ne vous oblige à répondre/)).toBeTruthy();
  });

  it("refuse une réponse vide sans appeler le serveur", () => {
    const repondre = afficher();
    taper("   ");
    envoyer();
    expect(repondre).not.toHaveBeenCalled();
    expect(retour().textContent).toMatch(/au moins un mot/);
  });

  it("refuse une réponse trop longue, en gardant le texte", () => {
    const repondre = afficher();
    const long = "a".repeat(501);
    taper(long);
    expect(saisie().getAttribute("aria-invalid")).toBe("true");
    envoyer();
    expect(repondre).not.toHaveBeenCalled();
    expect(retour().textContent).toMatch(/500 caractères/);
    expect(saisie().value).toBe(long);
  });

  it("annonce l'attente puis le verdict, avec texte, icône, points et œuvre à revoir", async () => {
    let terminer: (r: ResultatReponse) => void = () => undefined;
    const repondre = afficher(vi.fn(() => new Promise<ResultatReponse>((r) => (terminer = r))));
    taper("un télescope spatial");
    envoyer();

    expect(repondre).toHaveBeenCalledWith("un télescope spatial");
    expect(retour().getAttribute("aria-live")).toBe("polite");
    expect(retour().getAttribute("aria-busy")).toBe("true");
    expect(retour().textContent).toBe("Fortuna réfléchit…");
    expect(screen.getByRole<HTMLButtonElement>("button", { name: /Envoyer/ }).disabled).toBe(true);

    await act(async () => terminer(verdict()));

    expect(retour().getAttribute("aria-busy")).toBe("false");
    expect(screen.getByText("En partie")).toBeTruthy();
    expect(screen.getByText("◐").getAttribute("aria-hidden")).toBe("true");
    expect(screen.getByText("Presque : il manque l'année.")).toBeTruthy();
    expect(screen.getByText("un télescope spatial", { selector: "li" })).toBeTruthy();
    expect(screen.getByText("lancé en 2021")).toBeTruthy();
    const lien = screen.getByRole<HTMLAnchorElement>("link", { name: /Revoir l'œuvre/ });
    expect(lien.getAttribute("href")).toBe("/salle/espace?oeuvre=jwst-2021");
    expect(lien.textContent).toContain("« Le télescope James Webb »");
  });

  it("permet de réessayer sans pénalité ni compteur d'échecs", async () => {
    const repondre = afficher(
      vi
        .fn<(t: string) => Promise<ResultatReponse>>()
        .mockResolvedValueOnce(verdict({ verdict: "a_revoir" }))
        .mockResolvedValueOnce(verdict({ verdict: "juste", oeuvre_a_revoir: undefined })),
    );
    taper("je ne sais plus");
    envoyer();
    await terminerPromesses();
    expect(screen.getByText("À revoir")).toBeTruthy();

    taper("en 2021");
    fireEvent.click(screen.getByRole("button", { name: "Réessayer" }));
    await terminerPromesses();

    expect(repondre).toHaveBeenCalledTimes(2);
    expect(screen.getByText("Juste")).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Revoir/ })).toBeNull();
    expect(document.body.textContent).not.toMatch(/essai|tentative|échec/i);
  });

  it("affiche le retour de l'IA comme du texte, jamais comme du HTML", async () => {
    afficher(vi.fn().mockResolvedValue(verdict({ feedback: "<img src=x onerror=alert(1)>" })));
    taper("x");
    envoyer();
    await terminerPromesses();
    expect(document.querySelector("img")).toBeNull();
    expect(screen.getByText("<img src=x onerror=alert(1)>")).toBeTruthy();
  });

  it("signale une correction sans IA, et une œuvre sans titre connu", async () => {
    afficher(vi.fn().mockResolvedValue(verdict({ source: "local", oeuvre_a_revoir: "autre" })));
    taper("x");
    envoyer();
    await terminerPromesses();
    expect(screen.getByText(/sans IA pour le moment/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Revoir l'œuvre →" })).toBeTruthy();
  });

  it.each<[string, ResultatReponse | Error, RegExp]>([
    [
      "refus du serveur",
      { type: "refus", message: "Trop long côté serveur" },
      /Trop long côté serveur/,
    ],
    ["trop d'essais (429)", { type: "pause" }, /reprend son souffle/],
    ["question expirée", { type: "sans_question" }, /plus en jeu/],
    ["panne réseau", new Error("hors ligne"), /Votre texte est gardé/],
  ])("message clair et bienveillant : %s", async (_cas, reponse, attendu) => {
    const repondre = vi.fn(() =>
      reponse instanceof Error ? Promise.reject(reponse) : Promise.resolve(reponse),
    );
    afficher(repondre);
    taper("ma réponse");
    envoyer();
    await terminerPromesses();
    expect(retour().textContent).toMatch(attendu);
    expect(saisie().value).toBe("ma réponse");
  });

  it("chaque verdict a un texte et une icône", () => {
    for (const { icone, texte } of Object.values(LIBELLES_VERDICT)) {
      expect(icone).not.toBe("");
      expect(texte).not.toBe("");
    }
    expect(urlOeuvre("espace", "a b")).toBe("/salle/espace?oeuvre=a%20b");
  });
});

describe("useQuestionDeRetour", () => {
  it("demande la question au retour au hall", async () => {
    const sortie = vi.fn().mockResolvedValue(QUESTION);
    const { result } = renderHook(() => useQuestionDeRetour(sortie));
    await terminerPromesses();
    expect(result.current).toEqual(QUESTION);
    expect(sortie).toHaveBeenCalledOnce();
  });

  it("ne bloque jamais la visite en cas d'erreur", async () => {
    const { result } = renderHook(() =>
      useQuestionDeRetour(vi.fn().mockRejectedValue(new Error("hors ligne"))),
    );
    await terminerPromesses();
    expect(result.current).toBeNull();
  });

  it("ignore une réponse arrivée après le départ du hall", async () => {
    let terminer: (q: QuestionDeRetour) => void = () => undefined;
    const sortie = vi.fn(() => new Promise<QuestionDeRetour | null>((r) => (terminer = r)));
    const { result, unmount } = renderHook(() => useQuestionDeRetour(sortie));
    unmount();
    await act(async () => terminer(QUESTION));
    expect(result.current).toBeNull();
  });
});
