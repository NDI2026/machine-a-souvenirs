import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { uneOeuvre } from "../test/fixtures";
import { FichePanel } from "./FichePanel";

function afficher(index: number, total: number, onNaviguer = vi.fn()) {
  render(
    <FichePanel
      oeuvre={uneOeuvre()}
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
});
