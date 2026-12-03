import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Logo, Picto } from "./Picto";

describe("Picto", () => {
  it.each(["planete", "espace", "mobilite", "numerique", "societe", "loisirs"])(
    "dessine le pictogramme de la salle %s",
    (salle) => {
      const { container } = render(<Picto salle={salle} />);
      const svg = container.querySelector("svg");

      expect(svg).not.toBeNull();
      expect(svg?.getAttribute("aria-hidden")).toBe("true");
      expect(svg?.innerHTML).not.toBe("");
    },
  );

  it("prend la roulette pour une salle inconnue", () => {
    const inconnue = render(<Picto salle="inconnue" />).container.querySelector("svg");
    const roulette = render(<Picto salle="roulette" />).container.querySelector("svg");

    expect(inconnue?.innerHTML).toBe(roulette?.innerHTML);
  });

  it("applique la taille et la classe demandées", () => {
    const { container } = render(<Picto salle="espace" taille={48} className="grand" />);
    const svg = container.querySelector("svg");

    expect(svg?.getAttribute("width")).toBe("48");
    expect(svg?.getAttribute("class")).toBe("grand");
  });

  it("affiche un « 0 » typographique pour la salle secrète", () => {
    const { container } = render(<Picto salle="zero" taille={20} className="x" />);
    const zero = container.querySelector(".picto-zero");

    expect(zero?.textContent).toBe("0");
    expect(zero?.className).toBe("picto-zero x");
    expect((zero as HTMLElement | null)?.style.fontSize).toBe("19px");
  });

  it("n'ajoute pas de classe superflue au zéro sans className", () => {
    const { container } = render(<Picto salle="zero" />);

    expect(container.querySelector(".picto-zero")?.className.trim()).toBe("picto-zero");
  });
});

describe("Logo", () => {
  it.each([
    [undefined, "34"],
    [50, "50"],
  ])("garde les proportions de l'arche (taille %s)", (taille, largeur) => {
    const { container } = render(<Logo taille={taille} />);
    const svg = container.querySelector("svg");

    expect(svg?.getAttribute("width")).toBe(largeur);
    expect(Number(svg?.getAttribute("height"))).toBeCloseTo(Number(largeur) * 1.18);
  });
});
