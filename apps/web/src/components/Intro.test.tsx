import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { EtapeIntro } from "../logic/intro";
import { Intro, REPLIQUES_INTRO } from "./Intro";

function afficher(etape: EtapeIntro, ligne = 0, animationsReduites = false) {
  const onSuivant = vi.fn();
  const onPasser = vi.fn();
  const rendu = render(
    <Intro
      etape={etape}
      ligne={ligne}
      animationsReduites={animationsReduites}
      onSuivant={onSuivant}
      onPasser={onPasser}
    />,
  );
  return { onSuivant, onPasser, ...rendu };
}

/** Texte déjà tapé par la machine à écrire (la suite est réservée, invisible). */
const tape = () => document.querySelector(".intro__replique > span")?.textContent ?? "";
const bouton = (nom: RegExp | string) => screen.getByRole("button", { name: nom });

describe("Intro", () => {
  it("affiche le carton-titre pendant le vol d'arrivée, sans dialogue", () => {
    afficher("arrivee");

    expect(screen.getByRole("dialog", { name: /Machine à Souvenirs/ })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Machine à Souvenirs" })).toBeTruthy();
    expect(document.querySelector(".intro__dialogue")).toBeNull();
    expect(bouton("Passer l'intro")).toBeTruthy();
  });

  it("ne demande aucune information au visiteur", () => {
    afficher("accueil");

    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("tape la réplique de Fortuna lettre à lettre", () => {
    vi.useFakeTimers();
    afficher("accueil");

    expect(tape()).toBe("");
    act(() => vi.advanceTimersByTime(300));
    expect(tape().length).toBeGreaterThan(0);
    expect(REPLIQUES_INTRO[0]!.startsWith(tape())).toBe(true);

    act(() => vi.advanceTimersByTime(10_000));
    expect(tape()).toBe(REPLIQUES_INTRO[0]);
  });

  it("donne la réplique entière aux lecteurs d'écran, sans attendre", () => {
    afficher("accueil", 1);

    expect(document.querySelector('[aria-live="polite"]')?.textContent).toBe(REPLIQUES_INTRO[1]);
  });

  it("complète la réplique au premier clic, puis passe à la suivante", () => {
    const { onSuivant } = afficher("accueil");

    expect(document.activeElement).toBe(bouton("Suivant"));
    fireEvent.click(bouton("Suivant"));
    expect(tape()).toBe(REPLIQUES_INTRO[0]);
    expect(onSuivant).not.toHaveBeenCalled();

    fireEvent.click(bouton("Suivant"));
    expect(onSuivant).toHaveBeenCalledOnce();
  });

  it("avance aussi en cliquant n'importe où sur la boîte de dialogue", () => {
    const { onSuivant } = afficher("accueil", 0, true);

    fireEvent.click(screen.getByRole("region", { name: "Fortuna vous accueille" }));

    expect(onSuivant).toHaveBeenCalledOnce();
  });

  it("affiche tout de suite la réplique si les animations sont réduites", () => {
    afficher("accueil", 0, true);

    expect(tape()).toBe(REPLIQUES_INTRO[0]);
  });

  it("n'affiche rien (sans planter) au-delà de la dernière réplique", () => {
    afficher("accueil", REPLIQUES_INTRO.length, true);

    expect(tape()).toBe("");
  });

  it("invite à entrer dans le casino sur la dernière réplique", () => {
    afficher("accueil", REPLIQUES_INTRO.length - 1);

    expect(bouton("Entrer dans le casino")).toBeTruthy();
    expect(document.querySelectorAll(".intro__points i.actif")).toHaveLength(
      REPLIQUES_INTRO.length,
    );
  });

  it("recommence la machine à écrire à chaque nouvelle réplique", () => {
    vi.useFakeTimers();
    const { rerender, onSuivant, onPasser } = afficher("accueil");
    act(() => vi.advanceTimersByTime(10_000));

    rerender(
      <Intro
        etape="accueil"
        ligne={1}
        animationsReduites={false}
        onSuivant={onSuivant}
        onPasser={onPasser}
      />,
    );

    expect(tape()).toBe("");
  });

  it("se passe avec le bouton ou la touche Échap", () => {
    const { onPasser } = afficher("arrivee");

    fireEvent.click(bouton("Passer l'intro"));
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.keyDown(window, { key: "Enter" });

    expect(onPasser).toHaveBeenCalledTimes(2);
  });

  it("retire les bandes et le bouton pendant la sortie de Fortuna", () => {
    afficher("sortie");

    expect(document.querySelector(".intro--sortie")).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Passer l'intro" })).toBeNull();
  });
});
