import type { ComponentProps } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "./api";
import { HubApp } from "./HubApp";
import { REPLIQUES_INTRO } from "./components/Intro";
import type { HubCanvas } from "./scenes/Hub";
import { simulerMatchMedia } from "./test/media";
import { uneSalle, terminerPromesses } from "./test/fixtures";

type PropsScene = ComponentProps<typeof HubCanvas>;

// La scène WebGL n'est pas rendue en test : on garde seulement ce qu'elle reçoit.
const scene = vi.hoisted(() => ({ props: null as PropsScene | null }));
vi.mock("./scenes/Hub", () => ({
  HubCanvas: (props: PropsScene) => {
    scene.props = props;
    return null;
  },
}));

const SALLES = [
  uneSalle({ id: "espace", nom: "L'Espace" }),
  uneSalle({ id: "planete", nom: "La Planète" }),
  uneSalle({ id: "zero", nom: "Archives Corrompues", secrete: true }),
];

function propsScene(): PropsScene {
  if (!scene.props) throw new Error("La scène n'a pas été rendue");
  return scene.props;
}

/** La scène signale que la bille s'est arrêtée (avec le lancer en cours, s'il y en a un). */
function arreterLaRoue() {
  const { lancer, onArret } = propsScene();
  onArret(lancer ?? { index: 0, id: 0, alea: 0 });
}

const boutonLancer = () =>
  screen.getByRole<HTMLButtonElement>("button", { name: "Lancer la roue" });
const porte = (nom: string) =>
  screen.getByRole<HTMLButtonElement>("button", { name: new RegExp(nom) });
const annonce = () => document.querySelector(".hub-annonce")?.textContent;

async function afficher() {
  const naviguer = vi.fn();
  const rendu = render(<HubApp naviguer={naviguer} />);
  await terminerPromesses();
  return { naviguer, ...rendu };
}

describe("HubApp", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    scene.props = null;
    sessionStorage.setItem("mas:entree", "1");
    vi.spyOn(api, "salles").mockResolvedValue(SALLES);
    vi.spyOn(api, "sortie").mockResolvedValue(null);
  });

  afterEach(() => {
    window.history.replaceState(null, "", "/");
  });

  describe("arrivée du visiteur", () => {
    it("n'affiche pas l'intro une seconde fois dans la même session", async () => {
      await afficher();

      expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("joue l'intro au premier passage : vol d'arrivée, accueil de Fortuna, puis la rotonde", async () => {
      sessionStorage.clear();
      const session = vi.spyOn(api, "session").mockResolvedValue({ active: true });
      await afficher();

      // la caméra vole vers Fortuna : carton-titre, pas encore d'interface du casino
      expect(propsScene().intro).toBe("arrivee");
      expect(screen.getByRole("dialog")).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Lancer la roue" })).toBeNull();

      act(() => propsScene().onIntro("arrivee"));
      expect(propsScene().intro).toBe("accueil");

      // trois répliques : un clic affiche la réplique en entier, le suivant avance
      for (let i = 0; i < REPLIQUES_INTRO.length; i++) {
        expect(propsScene().ligne).toBe(i);
        const bouton = screen.getByRole("button", { name: /Suivant|Entrer dans le casino/ });
        fireEvent.click(bouton);
        fireEvent.click(bouton);
      }
      expect(propsScene().intro).toBe("sortie");

      act(() => propsScene().onIntro("sortie"));
      await terminerPromesses();

      expect(propsScene().intro).toBeNull();
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(boutonLancer()).toBeTruthy();
      expect(session).toHaveBeenCalledOnce();
      expect(sessionStorage.getItem("mas:entree")).toBe("1");
      expect(Object.keys(sessionStorage)).toEqual(["mas:entree"]);
    });

    it("laisse passer l'intro à tout moment", async () => {
      sessionStorage.clear();
      vi.spyOn(api, "session").mockResolvedValue({ active: true });
      await afficher();

      fireEvent.click(screen.getByRole("button", { name: "Passer l'intro" }));
      await terminerPromesses();

      expect(propsScene().intro).toBeNull();
      expect(boutonLancer()).toBeTruthy();
    });

    it("entre dans le casino même si la session anonyme échoue", async () => {
      sessionStorage.clear();
      vi.spyOn(api, "session").mockRejectedValue(new Error("hors ligne"));
      await afficher();

      fireEvent.keyDown(window, { key: "Escape" });
      await terminerPromesses();

      expect(screen.queryByRole("dialog")).toBeNull();
      expect(boutonLancer()).toBeTruthy();
    });

    it("n'avance pas l'intro sur une fin d'étape inattendue", async () => {
      sessionStorage.clear();
      await afficher();

      act(() => propsScene().onIntro("accueil"));

      expect(propsScene().intro).toBe("arrivee");
    });

    it("n'affiche aucun pseudo dans la barre", async () => {
      await afficher();

      expect(screen.queryByText(/Visiteur ·/)).toBeNull();
    });

    it("ignore une valeur inattendue dans le stockage et rouvre l'intro", async () => {
      sessionStorage.setItem("mas:entree", "<img src=x onerror=alert(1)>");
      await afficher();

      expect(screen.getByRole("dialog")).toBeTruthy();
    });

    it("fonctionne même si le navigateur bloque le stockage", async () => {
      sessionStorage.clear();
      vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
        throw new DOMException("bloqué", "SecurityError");
      });
      vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
        throw new DOMException("bloqué", "SecurityError");
      });
      vi.spyOn(api, "session").mockResolvedValue({ active: true });
      await afficher();

      expect(screen.getByRole("dialog")).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Passer l'intro" }));
      await terminerPromesses();

      expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("saute l'intro avec ?intro=non", async () => {
      sessionStorage.clear();
      window.history.replaceState(null, "", "/?intro=non");

      await afficher();

      expect(screen.queryByRole("dialog")).toBeNull();
    });
  });

  describe("portes", () => {
    it("propose seulement les salles publiques, avec leur numéro romain", async () => {
      await afficher();

      expect(screen.getAllByRole("listitem")).toHaveLength(2);
      expect(porte("L'Espace").textContent).toContain("II");
      expect(screen.queryByRole("button", { name: /Archives Corrompues/ })).toBeNull();
      expect(boutonLancer().disabled).toBe(false);
    });

    it("prévient si les salles ne se chargent pas, et bloque la roue", async () => {
      vi.spyOn(api, "salles").mockRejectedValue(new Error("hors ligne"));

      await afficher();

      expect(annonce()).toMatch(/Impossible de charger les salles/);
      expect(boutonLancer().disabled).toBe(true);
    });

    it.each([
      [false, 900],
      [true, 0],
    ])(
      "pousser une porte y mène (animations réduites : %s, après %i ms)",
      async (reduit, delai) => {
        simulerMatchMedia(reduit);
        const { naviguer } = await afficher();

        fireEvent.click(porte("La Planète"));

        expect(porte("La Planète").className).toContain("porte-btn--active");
        expect(propsScene().designee).toBe("planete");
        act(() => vi.advanceTimersByTime(Math.max(0, delai - 1)));
        expect(naviguer).toHaveBeenCalledTimes(delai ? 0 : 1);
        act(() => vi.advanceTimersByTime(1));
        expect(naviguer).toHaveBeenCalledExactlyOnceWith("/salle/planete");
      },
    );

    it("garde verrouillée la porte du zéro", async () => {
      const { naviguer } = await afficher();

      act(() => propsScene().onPorte("zero"));
      act(() => vi.runAllTimers());

      expect(annonce()).toMatch(/verrouillée/);
      expect(naviguer).not.toHaveBeenCalled();
    });

    it("annule la navigation prévue si la page est quittée", async () => {
      const { naviguer, unmount } = await afficher();

      fireEvent.click(porte("L'Espace"));
      unmount();
      vi.runAllTimers();

      expect(naviguer).not.toHaveBeenCalled();
    });
  });

  describe("roulette", () => {
    const TIRAGE = { case: 12, salle: "espace", nom: "L'Espace" };

    it("lance la bille, puis révèle la salle quand la roue s'arrête", async () => {
      vi.spyOn(api, "roulette").mockResolvedValue(TIRAGE);
      const { naviguer } = await afficher();

      fireEvent.click(boutonLancer());
      expect(annonce()).toBe("Rien ne va plus…");
      await terminerPromesses();

      const { lancer } = propsScene();
      expect(lancer).toMatchObject({ index: 12, id: 1 });
      expect(lancer?.alea).toBeGreaterThanOrEqual(0);
      expect(lancer?.alea).toBeLessThan(1);
      expect(boutonLancer().disabled).toBe(true);
      expect(porte("La Planète").disabled).toBe(true);
      expect(screen.queryByRole("article")).toBeNull();

      act(() => arreterLaRoue());

      expect(annonce()).toBe("La bille s'arrête : L'Espace.");
      expect(screen.getByRole("heading", { name: /La bille s'arrête sur L'Espace/ })).toBeTruthy();
      expect(screen.getByText(/La lumière désigne la porte II/)).toBeTruthy();
      expect(screen.getByText(/Chance : \d+ \/ 37/)).toBeTruthy();
      expect(screen.getByRole("link", { name: "Entrer maintenant" }).getAttribute("href")).toBe(
        "/salle/espace",
      );
      act(() => vi.advanceTimersByTime(3200));
      expect(naviguer).toHaveBeenCalledExactlyOnceWith("/salle/espace");
    });

    it("ignore les portes tant que la bille roule", async () => {
      vi.spyOn(api, "roulette").mockResolvedValue(TIRAGE);
      const { naviguer } = await afficher();

      fireEvent.click(boutonLancer());
      await terminerPromesses();
      act(() => propsScene().onPorte("planete"));
      act(() => vi.runAllTimers());

      expect(propsScene().designee).toBeNull();
      expect(naviguer).not.toHaveBeenCalled();
    });

    it("garde la roue bloquée après le tirage, jusqu'au départ vers la salle", async () => {
      const roulette = vi.spyOn(api, "roulette").mockResolvedValue(TIRAGE);
      await afficher();

      fireEvent.click(boutonLancer());
      await terminerPromesses();
      act(() => arreterLaRoue());
      fireEvent.click(boutonLancer());
      await terminerPromesses();

      expect(boutonLancer().disabled).toBe(true);
      expect(roulette).toHaveBeenCalledOnce();
    });

    it("révèle tout de suite le tirage si les animations sont réduites", async () => {
      simulerMatchMedia(true);
      vi.spyOn(api, "roulette").mockResolvedValue(TIRAGE);
      await afficher();

      fireEvent.click(boutonLancer());
      await terminerPromesses();

      expect(propsScene().lancer).toBeNull();
      expect(annonce()).toBe("La bille s'arrête : L'Espace.");
    });

    it("annonce l'ouverture de la salle secrète quand la bille tombe sur le zéro", async () => {
      simulerMatchMedia(true);
      vi.spyOn(api, "roulette").mockResolvedValue({
        case: 0,
        salle: "zero",
        nom: "Archives Corrompues",
      });
      await afficher();

      fireEvent.click(boutonLancer());
      await terminerPromesses();

      expect(screen.getByText(/Le zéro\. Une porte que personne n'avait remarquée/)).toBeTruthy();
      expect(screen.getByText("Salle 0")).toBeTruthy();
    });

    it("ne révèle rien si la roue s'arrête sans tirage en attente", async () => {
      await afficher();

      act(() => arreterLaRoue());

      expect(screen.queryByRole("article")).toBeNull();
      expect(annonce()).toBe("");
    });

    it("prévient si la roue est coincée, et permet de relancer", async () => {
      vi.spyOn(api, "roulette").mockRejectedValue(new Error("hors ligne"));
      await afficher();

      fireEvent.click(boutonLancer());
      await terminerPromesses();

      expect(annonce()).toBe("La roue est coincée… réessayez.");
      expect(boutonLancer().disabled).toBe(false);
    });
  });

  describe("Fortuna (défi All in)", () => {
    const QUESTION = {
      salleId: "espace",
      nomSalle: "L'Espace",
      question: "Qu'a observé le télescope James Webb ?",
      oeuvres: [],
    };

    it("sans salle quittée, pas de question", async () => {
      await afficher();

      expect(api.sortie).toHaveBeenCalledOnce();
      expect(screen.queryByRole("region", { name: /James Webb/ })).toBeNull();
    });

    it("au retour d'une salle, pose la question sans bloquer la roue", async () => {
      vi.spyOn(api, "sortie").mockResolvedValue(QUESTION);
      await afficher();

      expect(screen.getByRole("region", { name: QUESTION.question })).toBeTruthy();
      expect(boutonLancer().disabled).toBe(false);
    });

    it("relancer sans répondre : la roue tourne normalement, sans reproche", async () => {
      vi.spyOn(api, "sortie").mockResolvedValue(QUESTION);
      vi.spyOn(api, "roulette").mockResolvedValue({ case: 3, salle: "planete", nom: "La Planète" });
      const repondre = vi.spyOn(api, "repondre");
      await afficher();

      fireEvent.click(boutonLancer());
      await terminerPromesses();

      expect(annonce()).toBe("Rien ne va plus…");
      expect(screen.queryByRole("region", { name: QUESTION.question })).toBeNull();
      expect(repondre).not.toHaveBeenCalled();
      act(() => arreterLaRoue());
      expect(annonce()).toBe("La bille s'arrête : La Planète.");
    });
  });
});
