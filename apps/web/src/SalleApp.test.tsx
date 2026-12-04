import type { ComponentProps } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "./api";
import type { RoomScene } from "./scenes/RoomScene";
import { SalleApp } from "./SalleApp";
import { simulerMatchMedia } from "./test/media";
import { uneOeuvre, uneSalleDetaillee, terminerPromesses } from "./test/fixtures";

type PropsScene = ComponentProps<typeof RoomScene>;

// La scène WebGL n'est pas rendue en test : on garde seulement ce qu'elle reçoit.
const scene = vi.hoisted(() => ({ props: null as PropsScene | null }));
vi.mock("./scenes/RoomScene", () => ({
  DUREE_COULOIR: 4.2,
  EVT_NAVIGUER: "mas:naviguer",
  RoomScene: (props: PropsScene) => {
    scene.props = props;
    return null;
  },
}));

const OEUVRES = [
  uneOeuvre({ id: "jwst-2021", titre: "James Webb" }),
  uneOeuvre({ id: "mars-2039", titre: "Humains sur Mars", annee: 2039, statut: "futur" }),
];

function propsScene(): PropsScene {
  if (!scene.props) throw new Error("La scène n'a pas été rendue");
  return scene.props;
}

const carton = () => document.querySelector(".carton");

async function afficher(idSalle: string | null = "espace") {
  render(<SalleApp idSalle={idSalle} />);
  await terminerPromesses();
}

describe("SalleApp", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    scene.props = null;
    document.title = "";
  });

  it("annonce le chargement aux lecteurs d'écran", () => {
    vi.spyOn(api, "salle").mockReturnValue(new Promise(() => undefined));

    render(<SalleApp idSalle="espace" />);

    expect(screen.getByText("Chargement de la salle…")).toBeTruthy();
  });

  it("affiche la page « salle introuvable » sans id de salle, sans appeler l'API", async () => {
    const salle = vi.spyOn(api, "salle");

    await afficher(null);

    expect(screen.getByRole("heading", { name: "La bille est sortie du cylindre" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Retour à la rotonde" }).getAttribute("href")).toBe(
      "/",
    );
    expect(salle).not.toHaveBeenCalled();
  });

  it("affiche la page « salle introuvable » si l'API répond en erreur", async () => {
    vi.spyOn(api, "salle").mockRejectedValue(new Error("404"));

    await afficher("inconnue");

    expect(screen.getByRole("heading", { name: "La bille est sortie du cylindre" })).toBeTruthy();
  });

  describe("salle chargée", () => {
    beforeEach(() => {
      vi.spyOn(api, "salle").mockResolvedValue(
        uneSalleDetaillee(OEUVRES, { id: "espace", nom: "L'Espace" }),
      );
      vi.spyOn(api, "entree").mockResolvedValue(undefined);
    });

    afterEach(() => {
      window.history.replaceState(null, "", "/");
    });

    it("signale l'entrée dans la salle (question de retour de Fortuna)", async () => {
      await afficher();

      expect(api.entree).toHaveBeenCalledExactlyOnceWith("espace");
    });

    it("continue la visite si le signalement échoue", async () => {
      vi.spyOn(api, "entree").mockRejectedValue(new Error("hors ligne"));
      await afficher();
      act(() => vi.runAllTimers());

      expect(screen.getByRole("heading", { level: 2, name: "James Webb" })).toBeTruthy();
    });

    it("?oeuvre= (lien « Revoir l'œuvre ») amène la scène jusqu'à l'œuvre", async () => {
      window.history.replaceState(null, "", "/salle/espace?oeuvre=mars-2039");
      const ecoute = vi.fn();
      window.addEventListener("mas:naviguer", ecoute);
      await afficher();
      act(() => vi.runAllTimers());

      window.removeEventListener("mas:naviguer", ecoute);
      expect(ecoute).toHaveBeenCalledOnce();
      expect((ecoute.mock.calls[0]?.[0] as CustomEvent<number>).detail).toBe(1);
    });

    it("titre la page et transmet les œuvres à la scène 3D", async () => {
      await afficher();

      expect(api.salle).toHaveBeenCalledWith("espace");
      expect(document.title).toBe("L'Espace · Machine à Souvenirs");
      expect(screen.getByText("Salle II : L'Espace")).toBeTruthy();
      expect(propsScene()).toMatchObject({ salleId: "espace", nomSalle: "L'Espace", actif: 0 });
      expect(propsScene().oeuvres.map((o) => o.id)).toEqual(["jwst-2021", "mars-2039"]);
      expect(document.querySelector(".salle--secrete")).toBeNull();
    });

    it.each([
      [false, 3900],
      [true, 800],
    ])(
      "efface le carton au bout du couloir (animations réduites : %s, %i ms)",
      async (reduit, delai) => {
        simulerMatchMedia(reduit);
        await afficher();

        expect(carton()?.getAttribute("aria-hidden")).toBe("false");
        expect(screen.queryByRole("article")).toBeNull();
        act(() => vi.advanceTimersByTime(delai - 1));
        expect(carton()?.className).not.toContain("carton--parti");
        act(() => vi.advanceTimersByTime(1));

        expect(carton()?.className).toContain("carton--parti");
        expect(carton()?.getAttribute("aria-hidden")).toBe("true");
        expect(screen.getByRole("heading", { level: 2, name: "James Webb" })).toBeTruthy();
        expect(screen.getByText("Salle II · N° 1 / 2")).toBeTruthy();
      },
    );

    it("suit l'œuvre active de la scène et le rail de points", async () => {
      await afficher();
      act(() => vi.runAllTimers());

      act(() => propsScene().onActif(1));

      expect(screen.getByRole("heading", { level: 2, name: "Humains sur Mars" })).toBeTruthy();
      const points = document.querySelectorAll(".aide-rail .point");
      expect(points).toHaveLength(2);
      expect(points[1]?.className).toBe("point point--actif");
    });

    it("demande à la scène de passer à l'œuvre suivante", async () => {
      const ecoute = vi.fn();
      window.addEventListener("mas:naviguer", ecoute);
      await afficher();
      act(() => vi.runAllTimers());

      fireEvent.click(screen.getByRole("button", { name: "Suivante →" }));

      window.removeEventListener("mas:naviguer", ecoute);
      expect(ecoute).toHaveBeenCalledOnce();
      expect((ecoute.mock.calls[0]?.[0] as CustomEvent<number>).detail).toBe(1);
    });
  });

  it("habille la salle secrète : six écrans d'archives, les manquants sans date", async () => {
    vi.spyOn(api, "salle").mockResolvedValue(
      uneSalleDetaillee([uneOeuvre({ statut: "corrompu" })], {
        id: "zero",
        nom: "Archives",
        secrete: true,
      }),
    );

    await afficher("zero");
    act(() => vi.runAllTimers());

    expect(document.querySelector(".salle--secrete")).not.toBeNull();
    expect(screen.getByText("ARCHIVE CORROMPUE · FICTION")).toBeTruthy();
    expect(document.querySelectorAll(".aide-rail .point")).toHaveLength(6);
    expect(screen.getByText(/archive suivante/)).toBeTruthy();
    expect(propsScene().oeuvres).toHaveLength(6);

    act(() => propsScene().onActif(1));
    expect(document.querySelector(".cartel__annee")?.textContent).toBe("????");
  });

  it("n'affiche pas de cartel dans une salle vide", async () => {
    vi.spyOn(api, "salle").mockResolvedValue(uneSalleDetaillee([], { id: "inconnue" as "espace" }));

    await afficher("inconnue");
    act(() => vi.runAllTimers());

    expect(screen.queryByRole("article")).toBeNull();
    expect(screen.getByText(/^Salle\s+:/)).toBeTruthy();
  });
});
