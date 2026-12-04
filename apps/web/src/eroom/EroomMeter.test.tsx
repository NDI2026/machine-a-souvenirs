import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EroomMeter, naviguerAvecEroom } from "./EroomMeter";
import type { RessourceEroom } from "./measure";

const mesure = vi.hoisted(() => ({ octets: 0, ressources: [] as RessourceEroom[] }));
vi.mock("./measure", async (original) => ({
  ...(await original<typeof import("./measure")>()),
  mesurerPage: () => ({ octets: mesure.octets, ressources: mesure.ressources }),
}));

type Routes = Record<string, () => Response | Promise<Response>>;
const json = (corps: unknown, status = 200) =>
  new Response(JSON.stringify(corps), {
    status,
    headers: { "content-type": "application/json" },
  });
const SESSION = { dernierPoids: null, poidsTotal: 10_240, pages: 2 };

let assign: ReturnType<typeof vi.fn>;
let appels: { url: string; init?: RequestInit }[];

function serveur(routes: Routes = {}) {
  const toutes: Routes = {
    "GET /api/eroom": () => json(SESSION),
    "POST /api/eroom/mesure": () => json({ ...SESSION, pages: 3 }),
    ...routes,
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      appels.push({ url, init });
      const route = toutes[`${init?.method ?? "GET"} ${url}`];
      return route ? route() : json({}, 404);
    }),
  );
}
const mesures = () => appels.filter((a) => a.url === "/api/eroom/mesure");

beforeEach(() => {
  appels = [];
  mesure.octets = 0;
  mesure.ressources = [];
  assign = vi.fn();
  vi.spyOn(window, "location", "get").mockReturnValue({
    href: "http://localhost:3000/",
    origin: "http://localhost:3000",
    assign,
  } as unknown as Location);
  delete document.documentElement.dataset.eroomPalier;
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("EroomMeter en développement", () => {
  it("affiche un diagnostic local, sans appeler le serveur", async () => {
    serveur();
    render(<EroomMeter />);

    expect(screen.getByText("EROOM · diagnostic local (DEV)")).toBeTruthy();
    expect(screen.getByText("mesure en cours")).toBeTruthy();
    expect(screen.getByText("En attente des ressources de cette page.")).toBeTruthy();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("liste les ressources mesurées, en octets puis en Ko", async () => {
    mesure.octets = 2560;
    mesure.ressources = [
      { nom: "/salle", octets: 512, type: "document" },
      { nom: "/assets/salle.js", octets: 2048, type: "script" },
    ];
    render(<EroomMeter compact />);

    expect(await screen.findByText("2,5 Ko")).toBeTruthy();
    expect(screen.getByText("EROOM · DEV")).toBeTruthy();
    expect(screen.getByText("/salle · 512 o")).toBeTruthy();
    expect(screen.getByText("/assets/salle.js · 2 Ko")).toBeTruthy();
  });

  it("suit les ressources chargées après coup, et arrête de les suivre au démontage", async () => {
    const observer = { observe: vi.fn(), disconnect: vi.fn() };
    let rappel = () => {};
    vi.stubGlobal(
      "PerformanceObserver",
      class {
        constructor(fn: () => void) {
          rappel = fn;
        }
        observe = observer.observe;
        disconnect = observer.disconnect;
      },
    );
    const { unmount } = render(<EroomMeter />);

    mesure.octets = 4096;
    act(() => rappel());

    expect(screen.getByText("4 Ko")).toBeTruthy();
    unmount();
    expect(observer.disconnect).toHaveBeenCalled();
  });

  it("navigue directement, sans mesure", () => {
    naviguerAvecEroom("/salle/espace");

    expect(assign).toHaveBeenCalledWith("/salle/espace");
  });
});

describe("EroomMeter en production", () => {
  beforeEach(() => {
    vi.stubEnv("DEV", false);
    mesure.octets = 2048;
  });

  it.each([false, true])(
    "affiche le palier, la page et le cumul (compacte : %s)",
    async (compact) => {
      document.documentElement.dataset.eroomPalier = "T2";
      serveur();
      render(<EroomMeter compact={compact} />);

      expect(screen.getByText("Mémoire · T2")).toBeTruthy();
      expect(await screen.findByText("12 Ko")).toBeTruthy();
      expect(screen.getByText(/3 page/).textContent).toContain("3 pages");
    },
  );

  it.each([true, false])(
    "parle d'une seule page au début de la session (compacte : %s)",
    async (compact) => {
      serveur({ "GET /api/eroom": () => json({ ...SESSION, poidsTotal: 0, pages: 0 }) });
      render(<EroomMeter compact={compact} />);

      expect(screen.getByText("Mémoire · T0")).toBeTruthy();
      await waitFor(() => expect(screen.getAllByText("2 Ko")).toHaveLength(2));
      expect(screen.getByText(/1 page/).textContent).not.toContain("pages");
    },
  );

  it("ouvre une session si le visiteur n'en a pas", async () => {
    let ouverte = false;
    serveur({
      "GET /api/eroom": () => (ouverte ? json(SESSION) : json({}, 401)),
      "POST /api/session": () => {
        ouverte = true;
        return json({ active: true });
      },
    });
    render(<EroomMeter />);

    expect(await screen.findByText("12 Ko")).toBeTruthy();
    expect(appels.map((a) => a.url)).toEqual(["/api/eroom", "/api/session", "/api/eroom"]);
  });

  it.each([
    ["une réponse en erreur", () => json({}, 500), "Le serveur EROOM répond 500."],
    [
      "une panne sans explication",
      () => Promise.reject("coupure"),
      "La mesure EROOM est indisponible.",
    ],
  ])("signale %s", async (_cas, reponse, message) => {
    serveur({ "GET /api/eroom": reponse });
    render(<EroomMeter compact />);

    expect((await screen.findByRole("status")).textContent).toContain(message);
  });

  it("n'affiche plus rien d'une réponse arrivée après le démontage", async () => {
    let repondre = (_r: Response) => {};
    serveur({ "GET /api/eroom": () => new Promise((fin) => (repondre = fin)) });
    const { unmount } = render(<EroomMeter />);

    unmount();
    repondre(json({}, 500));

    await new Promise((fin) => setTimeout(fin, 0));
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("ignore une session arrivée après le démontage", async () => {
    let repondre = (_r: Response) => {};
    serveur({ "GET /api/eroom": () => new Promise((fin) => (repondre = fin)) });
    const { unmount } = render(<EroomMeter />);

    unmount();
    repondre(json(SESSION));

    await new Promise((fin) => setTimeout(fin, 0));
    expect(screen.queryByText("12 Ko")).toBeNull();
  });

  it("relaie les erreurs de navigation envoyées par le reste du site", async () => {
    serveur();
    render(<EroomMeter />);

    act(() => {
      window.dispatchEvent(new CustomEvent("mas:eroom-erreur", { detail: "Roulette bloquée." }));
    });
    expect(screen.getByRole("status").textContent).toContain("Roulette bloquée.");
    act(() => {
      window.dispatchEvent(new CustomEvent("mas:eroom-erreur", { detail: "" }));
    });
    expect(screen.getByRole("status").textContent).toContain(
      "La navigation n'a pas pu enregistrer la mesure EROOM.",
    );
  });

  describe("avant de quitter la page", () => {
    it("enregistre le poids une seule fois, puis navigue (naviguerAvecEroom)", async () => {
      serveur();
      render(<EroomMeter />);

      naviguerAvecEroom("/salle/espace");
      await waitFor(() => expect(assign).toHaveBeenCalledWith("/salle/espace"));
      naviguerAvecEroom("/");
      await waitFor(() => expect(assign).toHaveBeenCalledWith("/"));

      expect(mesures()).toHaveLength(1);
      expect(JSON.parse(String(mesures()[0]!.init!.body))).toEqual({ poids: 2048 });
    });

    it("ignore une demande de navigation sans adresse", async () => {
      serveur();
      render(<EroomMeter />);

      window.dispatchEvent(new CustomEvent("mas:eroom-navigation", { detail: 42 }));

      await new Promise((fin) => setTimeout(fin, 0));
      expect(mesures()).toHaveLength(0);
    });

    it.each([
      ["le poids est inconnu", 0, () => json(SESSION)],
      ["le serveur refuse la mesure", 2048, () => json({}, 500)],
    ])("reste sur la page si %s", async (_cas, octets, reponse) => {
      serveur({ "POST /api/eroom/mesure": reponse });
      render(<EroomMeter />);
      mesure.octets = octets;

      naviguerAvecEroom("/salle/espace");

      await new Promise((fin) => setTimeout(fin, 10));
      expect(assign).not.toHaveBeenCalled();
    });

    it("intercepte un clic sur un lien interne pour mesurer d'abord", async () => {
      serveur();
      render(
        <>
          <EroomMeter />
          <a href="/salle/espace">Espace</a>
        </>,
      );

      fireEvent.click(screen.getByText("Espace"));

      await waitFor(() =>
        expect(assign).toHaveBeenCalledWith("http://localhost:3000/salle/espace"),
      );
      expect(mesures()).toHaveLength(1);
    });

    it("reste sur la page si la mesure échoue après un clic", async () => {
      serveur({ "POST /api/eroom/mesure": () => json({}, 500) });
      render(
        <>
          <EroomMeter />
          <a href="/salle/espace">Espace</a>
        </>,
      );

      fireEvent.click(screen.getByText("Espace"));

      await waitFor(() => expect(mesures()).toHaveLength(1));
      await new Promise((fin) => setTimeout(fin, 0));
      expect(assign).not.toHaveBeenCalled();
    });

    it.each([
      ["un lien externe", { href: "https://ailleurs.test/" }, {}],
      ["un clic avec Maj", { href: "/x" }, { shiftKey: true }],
      ["un clic droit", { href: "/x" }, { button: 2 }],
      ["un nouvel onglet", { href: "/x", target: "_blank" }, {}],
      ["un téléchargement", { href: "/x", download: "" }, {}],
    ])("laisse faire le navigateur pour %s", async (_cas, attributs, options) => {
      serveur();
      render(
        <>
          <EroomMeter />
          <a {...attributs}>Lien</a>
        </>,
      );
      // la jauge écoute sur document : window passe après elle, et empêche jsdom de naviguer
      let empeche = true;
      const relever = (e: Event) => {
        empeche = e.defaultPrevented;
        e.preventDefault();
      };
      window.addEventListener("click", relever, { once: true });

      fireEvent.click(screen.getByText("Lien"), options);

      await new Promise((fin) => setTimeout(fin, 0));
      expect(empeche).toBe(false);
      expect(mesures()).toHaveLength(0);
    });

    it("ne touche pas à un clic déjà pris en charge, ni à un clic hors d'un lien", async () => {
      serveur();
      render(
        <>
          <EroomMeter />
          <a href="/x" onClick={(e) => e.preventDefault()}>
            Géré
          </a>
          <p>Texte</p>
        </>,
      );

      fireEvent.click(screen.getByText("Géré"));
      fireEvent.click(screen.getByText("Texte"));
      fireEvent.click(document);

      await new Promise((fin) => setTimeout(fin, 0));
      expect(mesures()).toHaveLength(0);
    });

    it("envoie le poids par beacon si la page se ferme sans mesure", async () => {
      const sendBeacon = vi.fn(() => true);
      vi.stubGlobal("navigator", { sendBeacon });
      serveur();
      render(<EroomMeter />);
      await screen.findByText("12 Ko");

      window.dispatchEvent(new Event("pagehide"));
      expect(sendBeacon).toHaveBeenCalledOnce();

      naviguerAvecEroom("/x");
      await waitFor(() => expect(assign).toHaveBeenCalled());
      window.dispatchEvent(new Event("pagehide"));
      expect(sendBeacon).toHaveBeenCalledOnce();
    });

    it("n'envoie rien par beacon si le poids est inconnu", async () => {
      const sendBeacon = vi.fn(() => true);
      vi.stubGlobal("navigator", { sendBeacon });
      mesure.octets = 0;
      serveur();
      render(<EroomMeter />);

      window.dispatchEvent(new Event("pagehide"));

      expect(sendBeacon).not.toHaveBeenCalled();
    });
  });

  it("fonctionne sans PerformanceObserver", async () => {
    vi.stubGlobal("PerformanceObserver", undefined);
    serveur();
    const { unmount } = render(<EroomMeter />);

    expect(await screen.findByText("12 Ko")).toBeTruthy();
    unmount();
  });
});
