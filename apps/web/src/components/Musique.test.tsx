import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { terminerPromesses } from "../test/fixtures";
import {
  BoutonMusique,
  CLE_MUSIQUE,
  MUSIQUE_AMBIANCE,
  VOLUME_AMBIANCE,
  useMusiqueAmbiance,
} from "./Musique";

function Banc() {
  const { active, basculer } = useMusiqueAmbiance();
  return <BoutonMusique active={active} onBasculer={basculer} />;
}

const play = () => vi.mocked(HTMLMediaElement.prototype.play);
const lecteurs = () => play().mock.contexts as HTMLAudioElement[];
const bouton = () => screen.getByRole("button", { name: "Musique d'ambiance" });

function masquerOnglet(masque: boolean) {
  Object.defineProperty(document, "hidden", { configurable: true, value: masque });
  document.dispatchEvent(new Event("visibilitychange"));
}

describe("musique d'ambiance", () => {
  it("joue la musique en boucle, à volume bas, dès l'arrivée si le navigateur l'accepte", async () => {
    render(<Banc />);
    await terminerPromesses();

    expect(play()).toHaveBeenCalledOnce();
    const [son] = lecteurs();
    expect(son?.src).toMatch(new RegExp(`${MUSIQUE_AMBIANCE.replaceAll(".", "\\.")}$`));
    expect(son?.loop).toBe(true);
    expect(son?.volume).toBe(VOLUME_AMBIANCE);
    expect(bouton().getAttribute("aria-pressed")).toBe("true");
  });

  it("attend le premier geste du visiteur si la lecture est refusée", async () => {
    play().mockRejectedValueOnce(new DOMException("pas de geste", "NotAllowedError"));
    render(<Banc />);
    await terminerPromesses();
    expect(play()).toHaveBeenCalledOnce();

    fireEvent.pointerDown(document.body);
    await terminerPromesses();
    expect(play()).toHaveBeenCalledTimes(2);

    // lecture partie : on n'écoute plus les gestes
    fireEvent.keyDown(document.body, { key: "a" });
    await terminerPromesses();
    expect(play()).toHaveBeenCalledTimes(2);
  });

  it("réessaie au geste suivant si un geste ne suffit pas à débloquer le son", async () => {
    play()
      .mockRejectedValueOnce(new DOMException("refus", "NotAllowedError"))
      .mockRejectedValueOnce(new DOMException("refus", "NotAllowedError"));
    render(<Banc />);
    await terminerPromesses();

    fireEvent.keyDown(document.body, { key: "Escape" });
    await terminerPromesses();
    fireEvent.pointerDown(document.body);
    await terminerPromesses();
    expect(play()).toHaveBeenCalledTimes(3);
  });

  it("le bouton coupe la musique et le choix est gardé pour la visite suivante", async () => {
    const pause = vi.mocked(HTMLMediaElement.prototype.pause);
    const { unmount } = render(<Banc />);
    await terminerPromesses();

    fireEvent.click(bouton());
    expect(bouton().getAttribute("aria-pressed")).toBe("false");
    expect(pause).toHaveBeenCalled();
    expect(localStorage.getItem(CLE_MUSIQUE)).toBe("non");

    unmount();
    play().mockClear();
    render(<Banc />);
    await terminerPromesses();
    expect(play()).not.toHaveBeenCalled();
    expect(bouton().getAttribute("aria-pressed")).toBe("false");

    fireEvent.click(bouton());
    await terminerPromesses();
    expect(play()).toHaveBeenCalledOnce();
    expect(localStorage.getItem(CLE_MUSIQUE)).toBe("oui");
  });

  it("un clic sur le bouton, musique bloquée, ne lance pas le son avant de le couper", async () => {
    play().mockRejectedValueOnce(new DOMException("pas de geste", "NotAllowedError"));
    render(<Banc />);
    await terminerPromesses();

    fireEvent.pointerDown(bouton());
    fireEvent.click(bouton());
    await terminerPromesses();
    expect(play()).toHaveBeenCalledOnce();
  });

  it("se met en pause quand l'onglet est masqué et reprend au retour", async () => {
    const pause = vi.mocked(HTMLMediaElement.prototype.pause);
    render(<Banc />);
    await terminerPromesses();

    act(() => masquerOnglet(true));
    expect(pause).toHaveBeenCalledOnce();

    act(() => masquerOnglet(false));
    await terminerPromesses();
    expect(play()).toHaveBeenCalledTimes(2);
    Reflect.deleteProperty(document, "hidden");
  });
});
