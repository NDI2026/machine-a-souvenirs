import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api, type QuestionPosee } from "../api";
import { terminerPromesses } from "../test/fixtures";
import { QuestionnairePanel } from "./QuestionnairePanel";

const QUESTIONS: QuestionPosee[] = [
  { id: "a#0", question: "Combien d'observatoires ?", oeuvre: { id: "a", titre: "Trou noir" } },
  { id: "b#1", question: "Quel est le nom de l'hélicoptère ?", oeuvre: { id: "b", titre: "Mars" } },
];

async function afficher(questions = QUESTIONS) {
  vi.spyOn(api, "questionnaire").mockResolvedValue({ questions });
  const onFermer = vi.fn();
  const onPartir = vi.fn();
  render(<QuestionnairePanel salleId="espace" onFermer={onFermer} onPartir={onPartir} />);
  await terminerPromesses();
  return { onFermer, onPartir };
}

describe("QuestionnairePanel", () => {
  afterEach(() => vi.restoreAllMocks());

  it("charge les questions de la salle, chacune avec son champ, focus sur le premier", async () => {
    await afficher();

    expect(api.questionnaire).toHaveBeenCalledWith("espace");
    const dialogue = screen.getByRole("dialog", { name: "Qu'avez-vous retenu ?" });
    expect(dialogue.getAttribute("aria-modal")).toBe("true");
    const champ = screen.getByRole("textbox", { name: /Combien d'observatoires/ });
    expect(document.activeElement).toBe(champ);
    expect(champ.getAttribute("maxlength")).toBe("300");
    expect(screen.getAllByRole("textbox")).toHaveLength(2);
    expect(screen.getByRole("link", { name: "Passer" }).getAttribute("href")).toBe("/");
  });

  it("annonce la préparation pendant le chargement", () => {
    vi.spyOn(api, "questionnaire").mockReturnValue(new Promise(() => undefined));
    render(<QuestionnairePanel salleId="espace" onFermer={vi.fn()} onPartir={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "Préparation des questions…" })).toBeTruthy();
    expect(screen.getByRole("dialog").getAttribute("aria-busy")).toBe("true");
  });

  it("part directement vers la rotonde si la salle n'a pas de questions ou en cas d'erreur", async () => {
    const { onPartir } = await afficher([]);
    expect(onPartir).toHaveBeenCalledOnce();

    vi.spyOn(api, "questionnaire").mockRejectedValue(new Error("500"));
    const partir = vi.fn();
    render(<QuestionnairePanel salleId="espace" onFermer={vi.fn()} onPartir={partir} />);
    await terminerPromesses();
    expect(partir).toHaveBeenCalledOnce();
  });

  it("envoie les réponses, puis affiche vrai / faux et la bonne réponse si c'est faux", async () => {
    await afficher();
    let terminer!: (v: unknown) => void;
    const verifier = vi
      .spyOn(api, "verifierQuestionnaire")
      .mockReturnValue(new Promise((r) => (terminer = r)) as never);

    await userEvent.type(screen.getByRole("textbox", { name: /observatoires/ }), "  huit ");
    await userEvent.click(screen.getByRole("button", { name: "Valider" }));

    expect(verifier).toHaveBeenCalledWith("espace", [
      { id: "a#0", texte: "  huit " },
      { id: "b#1", texte: "" },
    ]);
    expect(screen.getByRole("button", { name: "Vérification…" })).toHaveProperty("disabled", true);

    terminer({
      resultats: [
        { id: "a#0", question: "Combien d'observatoires ?", juste: true },
        { id: "b#1", question: "Quel est le nom ?", juste: false, bonneReponse: "Ingenuity" },
      ],
    });
    await terminerPromesses();

    expect(screen.getByRole("heading", { name: "Résultats" })).toBeTruthy();
    expect(screen.getByText("1 / 2 bonne réponse")).toBeTruthy();
    expect(screen.getByText("Votre réponse : huit")).toBeTruthy();
    expect(screen.getByText("Votre réponse : (aucune)")).toBeTruthy();
    expect(screen.getByText("✓ Vrai")).toBeTruthy();
    expect(screen.getByText("✗ Faux")).toBeTruthy();
    expect(screen.getByText("La bonne réponse était : Ingenuity")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Continuer vers la rotonde" }).getAttribute("href"),
    ).toBe("/");
  });

  it("compte au pluriel quand il y a plusieurs bonnes réponses", async () => {
    await afficher();
    vi.spyOn(api, "verifierQuestionnaire").mockResolvedValue({
      resultats: QUESTIONS.map((q) => ({ id: q.id, question: q.question, juste: true })),
    });
    await userEvent.click(screen.getByRole("button", { name: "Valider" }));
    await terminerPromesses();
    expect(screen.getByText("2 / 2 bonnes réponses")).toBeTruthy();
    expect(screen.queryByText(/La bonne réponse était/)).toBeNull();
  });

  it("garde les réponses et propose de réessayer si la vérification échoue (429, 503…)", async () => {
    await afficher();
    const verifier = vi
      .spyOn(api, "verifierQuestionnaire")
      .mockRejectedValueOnce(new Error("POST … → 429"))
      .mockResolvedValueOnce({
        resultats: [{ id: "a#0", question: "Combien d'observatoires ?", juste: true }],
      });
    const champ = screen.getByRole("textbox", { name: /observatoires/ });
    await userEvent.type(champ, "huit");

    await userEvent.click(screen.getByRole("button", { name: "Valider" }));
    await terminerPromesses();

    expect(screen.getByRole("alert").textContent).toMatch(/n'a pas abouti/);
    expect(screen.getByRole("textbox", { name: /observatoires/ })).toHaveProperty("value", "huit");
    expect(screen.getByRole("link", { name: "Passer" })).toBeTruthy();

    await userEvent.click(screen.getByRole("button", { name: "Valider" }));
    await terminerPromesses();

    expect(verifier).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("heading", { name: "Résultats" })).toBeTruthy();
  });

  it("garde le focus dans la fenêtre avec Tab et Maj+Tab", async () => {
    await afficher();
    const [premier] = screen.getAllByRole("textbox");
    const passer = screen.getByRole("link", { name: "Passer" });
    const tab = (shiftKey = false) =>
      fireEvent.keyDown(document.activeElement!, { key: "Tab", shiftKey });

    passer.focus();
    tab();
    expect(document.activeElement).toBe(premier);

    tab(true);
    expect(document.activeElement).toBe(passer);

    // au milieu de la fenêtre, le navigateur fait son travail
    expect(tab(true)).toBe(true);

    // un focus égaré hors de la fenêtre y revient
    document.body.focus();
    tab();
    expect(document.activeElement).toBe(premier);
  });

  it("n'a rien à focaliser pendant le chargement : Tab ne sort pas", () => {
    vi.spyOn(api, "questionnaire").mockReturnValue(new Promise(() => undefined));
    render(<QuestionnairePanel salleId="espace" onFermer={vi.fn()} onPartir={vi.fn()} />);
    const titre = screen.getByRole("heading", { name: "Préparation des questions…" });
    expect(document.activeElement).toBe(titre);
    expect(fireEvent.keyDown(titre, { key: "Tab" })).toBe(false);
    expect(document.activeElement).toBe(titre);
  });

  it("se referme avec Échap", async () => {
    const { onFermer } = await afficher();
    fireEvent.keyDown(window, { key: "Enter" });
    expect(onFermer).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onFermer).toHaveBeenCalledOnce();
  });
});
