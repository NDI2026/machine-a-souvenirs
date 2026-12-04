import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { uneOeuvre } from "../test/fixtures";
import { FichePanel } from "./FichePanel";

function afficher(index: number, total: number, onNaviguer = vi.fn(), oeuvre = uneOeuvre()) {
  render(
    <FichePanel
      oeuvre={oeuvre}
      index={index}
      total={total}
      salle="Salle II"
      onNaviguer={onNaviguer}
    />,
  );
  return onNaviguer;
}

describe("FichePanel", () => {
  it("présente le cartel de l'œuvre", () => {
    afficher(1, 3);

    expect(
      screen.getByRole("heading", { level: 2, name: "Le télescope spatial James Webb" }),
    ).toBeTruthy();
    expect(screen.getByText("RÉEL")).toBeTruthy();
    expect(screen.getByText("NASA, ESA et CSA")).toBeTruthy();
    expect(screen.getByText("Salle II · N° 2 / 3")).toBeTruthy();
    expect(screen.getByText("Inv. MAS.2021")).toBeTruthy();
  });

  it("crédite le tableau, avec un lien vers son origine", () => {
    const source = "https://commons.wikimedia.org/wiki/File:Black_hole.jpg";
    afficher(0, 1, vi.fn(), uneOeuvre({ credit: { auteur: "EHT", licence: "CC BY 4.0", source } }));

    const lien = screen.getByRole("link", { name: "EHT · CC BY 4.0" });
    expect(lien.getAttribute("href")).toBe(source);
    expect(lien.getAttribute("rel")).toBe("noreferrer");
  });

  it("crédite une affiche du projet sans lien", () => {
    afficher(0, 1, vi.fn(), uneOeuvre({ credit: { auteur: "Affiche MAS", licence: "originale" } }));

    expect(screen.getByText(/Affiche MAS · originale/)).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("n'affiche aucun crédit sans tableau", () => {
    afficher(0, 1);

    expect(document.querySelector(".cartel__credit")).toBeNull();
  });

  it("navigue vers l'œuvre précédente et la suivante", async () => {
    const onNaviguer = afficher(1, 3);

    await userEvent.click(screen.getByRole("button", { name: "← Précédente" }));
    await userEvent.click(screen.getByRole("button", { name: "Suivante →" }));

    expect(onNaviguer.mock.calls).toEqual([[-1], [1]]);
  });

  it.each([
    [0, 3, true, false],
    [2, 3, false, true],
    [0, 1, true, true],
  ])(
    "à l'œuvre %i sur %i, désactive les boutons aux extrémités",
    (index, total, precedente, suivante) => {
      afficher(index, total);

      expect(screen.getByRole<HTMLButtonElement>("button", { name: "← Précédente" }).disabled).toBe(
        precedente,
      );
      expect(screen.getByRole<HTMLButtonElement>("button", { name: "Suivante →" }).disabled).toBe(
        suivante,
      );
    },
  );

  it("sur la dernière œuvre, « Quitter la salle » remplace « Suivante » et ouvre la sortie", async () => {
    const onTerminer = vi.fn();
    render(
      <FichePanel
        oeuvre={uneOeuvre()}
        index={2}
        total={3}
        salle="Salle II"
        onNaviguer={vi.fn()}
        onTerminer={onTerminer}
      />,
    );

    expect(screen.queryByRole("button", { name: "Suivante →" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Quitter la salle →" }));
    expect(onTerminer).toHaveBeenCalledOnce();
  });

  it("avant la dernière œuvre, « Suivante » reste en place", () => {
    render(
      <FichePanel
        oeuvre={uneOeuvre()}
        index={0}
        total={3}
        salle="Salle II"
        onNaviguer={vi.fn()}
        onTerminer={vi.fn()}
      />,
    );
    expect(screen.getByRole("button", { name: "Suivante →" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Quitter la salle →" })).toBeNull();
  });
});
