import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { api } from "../api";
import { Intro } from "./Intro";

function afficher() {
  const onEntrer = vi.fn();
  render(<Intro onEntrer={onEntrer} />);
  return { onEntrer };
}

const boutonEntrer = () =>
  screen.getByRole<HTMLButtonElement>("button", { name: "Entrer dans la machine" });

describe("Intro", () => {
  it("donne le focus au bouton d'entrée à l'ouverture", () => {
    afficher();

    expect(document.activeElement).toBe(boutonEntrer());
    expect(screen.getByRole("dialog", { name: "Machine à Souvenirs" })).toBeTruthy();
  });

  it("ne demande aucune information au visiteur", () => {
    afficher();

    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("ouvre une session anonyme puis fait entrer le visiteur", async () => {
    const session = vi.spyOn(api, "session").mockResolvedValue({ active: true });
    const { onEntrer } = afficher();

    await userEvent.click(boutonEntrer());

    expect(session).toHaveBeenCalledWith();
    expect(onEntrer).toHaveBeenCalledOnce();
  });

  it("signale une machine injoignable et réactive le bouton", async () => {
    vi.spyOn(api, "session").mockRejectedValue(new Error("hors ligne"));
    const { onEntrer } = afficher();

    await userEvent.click(boutonEntrer());

    expect((await screen.findByRole("alert")).textContent).toMatch(/ne répond pas/);
    expect(boutonEntrer().disabled).toBe(false);
    expect(onEntrer).not.toHaveBeenCalled();
  });

  it("efface l'erreur précédente à la tentative suivante", async () => {
    const session = vi.spyOn(api, "session").mockRejectedValueOnce(new Error("hors ligne"));
    session.mockResolvedValueOnce({ active: true });
    const { onEntrer } = afficher();

    await userEvent.click(boutonEntrer());
    await screen.findByRole("alert");
    await userEvent.click(boutonEntrer());

    expect(screen.queryByRole("alert")).toBeNull();
    expect(onEntrer).toHaveBeenCalledOnce();
  });

  it("désactive le bouton pendant l'envoi", async () => {
    vi.spyOn(api, "session").mockReturnValue(new Promise(() => undefined));
    afficher();

    await userEvent.click(boutonEntrer());

    expect(boutonEntrer().disabled).toBe(true);
  });
});
