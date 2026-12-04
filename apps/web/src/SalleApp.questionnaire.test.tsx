import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "./api";
import { allerALaRotonde } from "./logic/navigation";
import { SalleApp } from "./SalleApp";
import { terminerPromesses, uneOeuvre, uneSalleDetaillee } from "./test/fixtures";

vi.mock("./scenes/RoomScene", () => ({
  DUREE_COULOIR: 4.2,
  EVT_NAVIGUER: "mas:naviguer",
  RoomScene: () => null,
}));
vi.mock("./logic/navigation", async (original) => ({
  ...(await original<typeof import("./logic/navigation")>()),
  allerALaRotonde: vi.fn(),
}));

const lienSortie = () => screen.getByRole("link", { name: "← La rotonde" });

describe("SalleApp : questionnaire de sortie", () => {
  beforeEach(async () => {
    vi.useFakeTimers();
    vi.spyOn(api, "salle").mockResolvedValue(uneSalleDetaillee([uneOeuvre()]));
    render(<SalleApp idSalle="espace" />);
    await terminerPromesses();
    act(() => vi.runAllTimers());
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("ouvre le questionnaire au lieu de quitter la salle", async () => {
    vi.spyOn(api, "questionnaire").mockResolvedValue({
      questions: [{ id: "a#0", question: "Combien ?", oeuvre: { id: "a", titre: "A" } }],
    });

    const clic = fireEvent.click(lienSortie());
    await terminerPromesses();

    expect(clic).toBe(false); // navigation empêchée
    expect(api.questionnaire).toHaveBeenCalledWith("espace");
    expect(screen.getByRole("dialog", { name: "Qu'avez-vous retenu ?" })).toBeTruthy();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(lienSortie());
  });

  it("ouvre le questionnaire au bout du rail, avec « Quitter la salle »", async () => {
    vi.spyOn(api, "questionnaire").mockResolvedValue({
      questions: [{ id: "a#0", question: "Combien ?", oeuvre: { id: "a", titre: "A" } }],
    });

    fireEvent.click(screen.getByRole("button", { name: "Quitter la salle →" }));
    await terminerPromesses();

    expect(api.questionnaire).toHaveBeenCalledWith("espace");
    expect(screen.getByRole("dialog", { name: "Qu'avez-vous retenu ?" })).toBeTruthy();
  });

  it("laisse un clic modifié (nouvel onglet) ouvrir la rotonde sans questionnaire", () => {
    const questionnaire = vi.spyOn(api, "questionnaire");
    expect(fireEvent.click(lienSortie(), { ctrlKey: true })).toBe(true);
    expect(questionnaire).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("part vers la rotonde si les questions ne peuvent pas être chargées", async () => {
    vi.spyOn(api, "questionnaire").mockRejectedValue(new Error("500"));
    fireEvent.click(lienSortie());
    await terminerPromesses();
    expect(allerALaRotonde).toHaveBeenCalledOnce();
  });
});
