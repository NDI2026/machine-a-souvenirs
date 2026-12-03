import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { api } from "../api";
import { Intro } from "./Intro";

function afficher() {
  const onEntrer = vi.fn();
  render(<Intro onEntrer={onEntrer} />);
  return { onEntrer, champ: screen.getByRole("textbox", { name: /Votre pseudo/ }) };
}

const boutonEntrer = () =>
  screen.getByRole<HTMLButtonElement>("button", { name: "Entrer dans la machine" });
const boutonPasser = () =>
  screen.getByRole<HTMLButtonElement>("button", { name: "Passer l'intro" });

describe("Intro", () => {
  it("donne le focus au champ pseudo à l'ouverture", () => {
    const { champ } = afficher();

    expect(document.activeElement).toBe(champ);
    expect(screen.getByRole("dialog", { name: "Machine à Souvenirs" })).toBeTruthy();
  });

  it("ouvre la session avec le pseudo saisi, sans espaces superflus", async () => {
    const session = vi.spyOn(api, "session").mockResolvedValue({ pseudo: "Ada" });
    const { onEntrer, champ } = afficher();

    await userEvent.type(champ, "  Ada  ");
    await userEvent.click(boutonEntrer());

    expect(session).toHaveBeenCalledWith("Ada");
    expect(onEntrer).toHaveBeenCalledWith("Ada");
  });

  it("laisse le serveur choisir un pseudo si le champ est vide", async () => {
    const session = vi.spyOn(api, "session").mockResolvedValue({ pseudo: "Visiteur 42" });
    const { onEntrer } = afficher();

    await userEvent.click(boutonEntrer());

    expect(session).toHaveBeenCalledWith(undefined);
    expect(onEntrer).toHaveBeenCalledWith("Visiteur 42");
  });

  it("ignore le pseudo saisi quand on passe l'intro", async () => {
    const session = vi.spyOn(api, "session").mockResolvedValue({ pseudo: "Visiteur 7" });
    const { onEntrer, champ } = afficher();

    await userEvent.type(champ, "Ada");
    await userEvent.click(boutonPasser());

    expect(session).toHaveBeenCalledWith(undefined);
    expect(onEntrer).toHaveBeenCalledWith("Visiteur 7");
  });

  it("refuse un pseudo invalide, puis efface l'erreur à la saisie suivante", async () => {
    const session = vi.spyOn(api, "session");
    const { onEntrer, champ } = afficher();

    await userEvent.type(champ, "<script>");
    await userEvent.click(boutonEntrer());

    expect(screen.getByRole("alert").textContent).toMatch(/Lettres, chiffres/);
    expect(champ.getAttribute("aria-invalid")).toBe("true");
    expect(champ.getAttribute("aria-describedby")).toBe("intro-erreur");
    expect(session).not.toHaveBeenCalled();
    expect(onEntrer).not.toHaveBeenCalled();

    await userEvent.type(champ, "x");

    expect(screen.queryByRole("alert")).toBeNull();
    expect(champ.getAttribute("aria-invalid")).toBeNull();
  });

  it("signale une machine injoignable et réactive les boutons", async () => {
    vi.spyOn(api, "session").mockRejectedValue(new Error("hors ligne"));
    const { onEntrer } = afficher();

    await userEvent.click(boutonPasser());

    expect((await screen.findByRole("alert")).textContent).toMatch(/ne répond pas/);
    expect(boutonEntrer().disabled).toBe(false);
    expect(boutonPasser().disabled).toBe(false);
    expect(onEntrer).not.toHaveBeenCalled();
  });

  it("désactive les boutons pendant l'envoi", async () => {
    vi.spyOn(api, "session").mockReturnValue(new Promise(() => undefined));
    afficher();

    await userEvent.click(boutonEntrer());

    expect(boutonEntrer().disabled).toBe(true);
    expect(boutonPasser().disabled).toBe(true);
  });
});
