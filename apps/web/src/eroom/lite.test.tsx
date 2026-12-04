import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** three.js simulé : jsdom n'a pas de WebGL. `echouer` fait planter le rendu. */
const trois = vi.hoisted(() => ({ echouer: false, rendus: 0, tailles: 0, objets: 0 }));

vi.mock("three", () => {
  const vecteur = () => ({ set: () => {} });
  class Scene {
    background: unknown = null;
    add() {
      trois.objets++;
    }
  }
  class Color {}
  class PerspectiveCamera {
    aspect = 1;
    position = vecteur();
    updateProjectionMatrix() {}
  }
  class WebGLRenderer {
    constructor() {
      if (trois.echouer) throw new Error("pas de WebGL");
    }
    setPixelRatio() {}
    setSize() {
      trois.tailles++;
    }
    render() {
      trois.rendus++;
    }
  }
  class HemisphereLight {}
  class Mesh {
    position = vecteur();
    rotation = { y: 0 };
    lookAt() {}
  }
  class TorusGeometry {}
  class BoxGeometry {}
  class MeshBasicMaterial {}
  return {
    Scene,
    Color,
    PerspectiveCamera,
    WebGLRenderer,
    HemisphereLight,
    Mesh,
    TorusGeometry,
    BoxGeometry,
    MeshBasicMaterial,
  };
});

const mesure = vi.hoisted(() => ({ octets: 20_480 }));
vi.mock("./measure", async (original) => ({
  ...(await original<typeof import("./measure")>()),
  mesurerPage: () => ({ octets: mesure.octets, ressources: [] }),
}));

const SALLES = [
  { id: "espace", nom: "Espace", couleur: "#000000", intro: "", secrete: false },
  { id: "zero", nom: "Archives", couleur: "#000000", intro: "", secrete: true },
];
const ESPACE = {
  ...SALLES[0],
  intro: "Au-delà du ciel.",
  oeuvres: [
    {
      id: "dart-2022",
      annee: 2022,
      titre: "DART",
      resume: "La sonde percute.",
      description: "Longue description.",
      pourquoi: "Elle protège.",
      auteurs: "NASA",
    },
  ],
};
const ETAT = { dernierPoids: null, poidsTotal: 10_240, pages: 2 };

type Reponse = { status?: number; corps?: unknown };
type Routes = Record<string, Reponse | Reponse[]>;

/** fetch simulé par chemin (une liste = réponses successives) ; garde la trace des appels. */
function simulerFetch(routes: Routes) {
  const appels: Array<{ url: string; init?: RequestInit }> = [];
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    appels.push({ url, init });
    const prevue = routes[url];
    const reponse = Array.isArray(prevue) ? (prevue.shift() ?? {}) : (prevue ?? { status: 404 });
    const status = reponse.status ?? 200;
    return new Response(JSON.stringify(reponse.corps ?? {}), { status });
  });
  vi.stubGlobal("fetch", fetch);
  return appels;
}

function preparerPage(page: "hub" | "salle", chemin: string) {
  window.history.replaceState(null, "", chemin);
  document.body.dataset.eroomPage = page;
  document.body.innerHTML =
    '<canvas id="scene"></canvas><p id="meter"></p><nav id="rooms"></nav><main id="content"></main>';
}

/** Charge le module (il démarre tout seul), puis attend la fin du démarrage. */
async function demarrer(fini: () => void) {
  vi.resetModules();
  await import("./lite");
  await vi.waitFor(fini);
}

const compteur = () => document.querySelector("#meter")!.textContent ?? "";
const contenu = () => document.querySelector("#content")!;

/** Écouteurs posés par le module sur document et window, retirés après chaque test. */
let ecouteurs: Array<() => void> = [];

function suivreEcouteurs(cible: Document | Window) {
  const ajouter = cible.addEventListener.bind(cible);
  vi.spyOn(cible, "addEventListener").mockImplementation((type, ecouteur, options) => {
    ajouter(type, ecouteur, options);
    ecouteurs.push(() => cible.removeEventListener(type, ecouteur, options));
  });
}

beforeEach(() => {
  suivreEcouteurs(document);
  suivreEcouteurs(window);
  Object.assign(trois, { echouer: false, rendus: 0, tailles: 0, objets: 0 });
  mesure.octets = 20_480;
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.stubGlobal(
    "PerformanceObserver",
    class {
      observe() {}
    },
  );
});

afterEach(() => {
  for (const retirer of ecouteurs) retirer();
  ecouteurs = [];
  document.body.innerHTML = "";
  delete document.body.dataset.eroomPage;
});

describe("page légère EROOM · rotonde", () => {
  it("crée la session si besoin, liste les salles publiques et affiche le poids", async () => {
    const appels = simulerFetch({
      "/api/eroom": [{ status: 401 }, { corps: ETAT }],
      "/api/session": { status: 201 },
      "/api/salles": { corps: SALLES },
    });
    preparerPage("hub", "/");
    await demarrer(() => expect(document.querySelectorAll("#rooms a")).toHaveLength(1));

    expect(appels.map((a) => a.url)).toEqual([
      "/api/eroom",
      "/api/session",
      "/api/eroom",
      "/api/salles",
    ]);
    const lien = document.querySelector<HTMLAnchorElement>("#rooms a")!;
    expect(lien.getAttribute("href")).toBe("/salle/espace");
    expect(lien.textContent).toBe("Espace");
    // 20 Ko de page + 10 Ko déjà vus ; la page courante compte pour une de plus.
    expect(compteur()).toBe("Mémoire T1 · Page 20 Ko · Session 30 Ko · 3 page(s) · méthode");
    expect(document.querySelectorAll("#meter a")).toHaveLength(1);
    expect(trois.rendus).toBe(1);
    expect(trois.objets).toBe(8); // lumière, anneau, six portes

    window.dispatchEvent(new Event("resize"));
    expect(trois.tailles).toBe(2);
  });

  it("enregistre le poids avant de suivre un lien du site, et pas les autres clics", async () => {
    const appels = simulerFetch({
      "/api/eroom": { corps: ETAT },
      "/api/salles": { corps: SALLES },
      "/api/eroom/mesure": { corps: { ...ETAT, pages: 3 } },
    });
    preparerPage("hub", "/");
    await demarrer(() => expect(document.querySelectorAll("#rooms a")).toHaveLength(1));
    const lien = document.querySelector<HTMLAnchorElement>("#rooms a")!;
    const mesures = () => appels.filter((a) => a.url === "/api/eroom/mesure");

    // Ignorés : clic avec Ctrl, clic droit, lien externe, lien de téléchargement.
    lien.dispatchEvent(new MouseEvent("click", { bubbles: true, ctrlKey: true }));
    lien.dispatchEvent(new MouseEvent("click", { bubbles: true, button: 2 }));
    const externe = document.createElement("a");
    externe.href = "https://ailleurs.example.org/";
    const telechargement = document.createElement("a");
    telechargement.href = "/fichier.zip";
    telechargement.setAttribute("download", "");
    document.body.append(externe, telechargement);
    for (const a of [externe, telechargement]) {
      a.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    }
    document.body.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(mesures()).toHaveLength(0);

    const clic = new MouseEvent("click", { bubbles: true, cancelable: true });
    lien.dispatchEvent(clic);
    expect(clic.defaultPrevented).toBe(true);
    await vi.waitFor(() => expect(mesures()).toHaveLength(1));
    expect(mesures()[0]!.init).toMatchObject({ method: "POST", body: '{"poids":20480}' });
  });

  it("affiche l'erreur si l'enregistrement échoue", async () => {
    simulerFetch({
      "/api/eroom": { corps: ETAT },
      "/api/salles": { corps: SALLES },
      "/api/eroom/mesure": { status: 503 },
    });
    preparerPage("hub", "/");
    await demarrer(() => expect(document.querySelectorAll("#rooms a")).toHaveLength(1));
    document
      .querySelector("#rooms a")!
      .dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    await vi.waitFor(() => expect(compteur()).toBe("Enregistrement EROOM impossible (503)."));
  });

  it("refuse d'enregistrer une page sans poids mesuré", async () => {
    simulerFetch({ "/api/eroom": { corps: ETAT }, "/api/salles": { corps: SALLES } });
    preparerPage("hub", "/");
    await demarrer(() => expect(document.querySelectorAll("#rooms a")).toHaveLength(1));
    mesure.octets = 0;
    document
      .querySelector("#rooms a")!
      .dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    await vi.waitFor(() => expect(compteur()).toBe("Le poids de la page n'a pas pu être mesuré."));
  });

  it("envoie le poids en balise quand on quitte la page", async () => {
    simulerFetch({ "/api/eroom": { corps: ETAT }, "/api/salles": { corps: SALLES } });
    const sendBeacon = vi.fn(() => true);
    vi.stubGlobal("navigator", { ...navigator, sendBeacon });
    preparerPage("hub", "/");
    await demarrer(() => expect(document.querySelectorAll("#rooms a")).toHaveLength(1));
    window.dispatchEvent(new Event("pagehide"));
    expect(sendBeacon).toHaveBeenCalledWith("/api/eroom/mesure", expect.any(Blob));

    mesure.octets = 0;
    window.dispatchEvent(new Event("pagehide"));
    expect(sendBeacon).toHaveBeenCalledTimes(1);
  });

  it("ne compte la page qu'une fois : pas de balise après l'enregistrement du clic", async () => {
    const appels = simulerFetch({
      "/api/eroom": { corps: ETAT },
      "/api/salles": { corps: SALLES },
      "/api/eroom/mesure": { corps: { ...ETAT, pages: 3 } },
    });
    const sendBeacon = vi.fn(() => true);
    vi.stubGlobal("navigator", { ...navigator, sendBeacon });
    preparerPage("hub", "/");
    await demarrer(() => expect(document.querySelectorAll("#rooms a")).toHaveLength(1));

    const lien = document.querySelector<HTMLAnchorElement>("#rooms a")!;
    lien.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    await vi.waitFor(() =>
      expect(appels.filter((a) => a.url === "/api/eroom/mesure")).toHaveLength(1),
    );
    lien.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    window.dispatchEvent(new Event("pagehide"));

    await Promise.resolve();
    expect(appels.filter((a) => a.url === "/api/eroom/mesure")).toHaveLength(1);
    expect(sendBeacon).not.toHaveBeenCalled();
  });

  it("joint à sa mesure le numéro de page inscrit par le serveur", async () => {
    const appels = simulerFetch({
      "/api/eroom": { corps: ETAT },
      "/api/salles": { corps: SALLES },
      "/api/eroom/mesure": { corps: { ...ETAT, pages: 3 } },
    });
    preparerPage("hub", "/");
    document.documentElement.dataset.eroomNumero = "3";
    try {
      await demarrer(() => expect(document.querySelectorAll("#rooms a")).toHaveLength(1));
      document
        .querySelector("#rooms a")!
        .dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
      await vi.waitFor(() =>
        expect(appels.find((a) => a.url === "/api/eroom/mesure")?.init).toMatchObject({
          body: '{"poids":20480,"numero":3}',
        }),
      );
    } finally {
      delete document.documentElement.dataset.eroomNumero;
    }
  });

  it("cache la scène 3D si WebGL manque, et la page reste utilisable", async () => {
    trois.echouer = true;
    vi.spyOn(console, "error").mockImplementation(() => {});
    simulerFetch({ "/api/eroom": { corps: ETAT }, "/api/salles": { corps: SALLES } });
    preparerPage("hub", "/");
    await demarrer(() => expect(document.querySelectorAll("#rooms a")).toHaveLength(1));
    expect(document.querySelector<HTMLCanvasElement>("#scene")!.hidden).toBe(true);
  });
});

describe("page légère EROOM · salle", () => {
  it("affiche la salle et le texte complet de ses œuvres", async () => {
    simulerFetch({ "/api/eroom": { corps: ETAT }, "/api/salles/espace": { corps: ESPACE } });
    preparerPage("salle", "/salle/espace");
    await demarrer(() => expect(contenu().querySelector("h1")?.textContent).toBe("Espace"));
    expect(contenu().querySelector("h2")!.textContent).toBe("2022 · DART");
    expect(contenu().textContent).toContain("Pourquoi c'est une réussite : Elle protège.");
    expect(contenu().textContent).toContain("Par : NASA");
  });

  it("annonce une salle introuvable", async () => {
    simulerFetch({ "/api/eroom": { corps: ETAT } });
    preparerPage("salle", "/salle/");
    await demarrer(() =>
      expect(contenu().querySelector('[role="alert"]')?.textContent).toBe(
        "Cette salle est introuvable.",
      ),
    );
  });

  it("annonce une erreur du serveur", async () => {
    simulerFetch({ "/api/eroom": { corps: ETAT }, "/api/salles/espace": { status: 500 } });
    preparerPage("salle", "/salle/espace");
    await demarrer(() =>
      expect(contenu().querySelector('[role="alert"]')?.textContent).toBe("Le serveur répond 500."),
    );
  });

  it("annonce une session illisible ou impossible à créer", async () => {
    simulerFetch({ "/api/eroom": { status: 500 } });
    preparerPage("salle", "/salle/espace");
    await demarrer(() =>
      expect(contenu().querySelector('[role="alert"]')?.textContent).toBe(
        "Lecture de session impossible (500).",
      ),
    );
    simulerFetch({ "/api/eroom": { status: 401 }, "/api/session": { status: 429 } });
    preparerPage("salle", "/salle/espace");
    await demarrer(() =>
      expect(contenu().querySelector('[role="alert"]')?.textContent).toBe(
        "Création de session impossible (429).",
      ),
    );
  });
});
