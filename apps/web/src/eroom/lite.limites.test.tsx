import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// three.js réel, sauf le moteur de rendu : jsdom n'a pas de WebGL
const rendu = vi.hoisted(() => ({ casse: false, images: 0 }));
vi.mock("three", async (importOriginal) => ({
  ...(await importOriginal<typeof import("three")>()),
  WebGLRenderer: class {
    constructor() {
      if (rendu.casse) throw new Error("pas de WebGL");
    }
    setPixelRatio() {}
    setSize() {}
    render() {
      rendu.images++;
    }
  },
}));
const mesure = vi.hoisted(() => ({ octets: 2048 }));
vi.mock("./measure", async (original) => ({
  ...(await original<typeof import("./measure")>()),
  mesurerPage: () => ({ octets: mesure.octets, ressources: [] }),
}));

type Routes = Record<string, () => Response>;
const json = (corps: unknown, status = 200) =>
  new Response(JSON.stringify(corps), {
    status,
    headers: { "content-type": "application/json" },
  });
const SESSION = { dernierPoids: null, poidsTotal: 10_240, pages: 2 };
const SALLES = [
  { id: "espace", nom: "Espace", couleur: "#000", intro: "", secrete: false },
  { id: "zero", nom: "Zéro", couleur: "#000", intro: "", secrete: true },
];
const DETAIL = {
  ...SALLES[0],
  intro: "Le ciel, de près.",
  oeuvres: [
    {
      id: "trou-noir-2019",
      annee: 2019,
      titre: "Le trou noir",
      resume: "Une image.",
      description: "Une image historique.",
      pourquoi: "La coopération.",
      auteurs: "EHT",
    },
  ],
};

let appels: { url: string; init?: RequestInit }[];
let assign: ReturnType<typeof vi.fn>;

/** Charge la page légère sur `chemin`, avec les réponses du serveur données. */
const PAGE = `<canvas id="scene"></canvas><span id="meter"></span>
    <section id="content"><nav id="rooms"></nav></section>`;

async function ouvrir(page: "hub" | "salle", chemin: string, routes: Routes = {}, html = PAGE) {
  document.body.dataset.eroomPage = page;
  document.body.innerHTML = html;
  const base = "http://localhost:3000";
  assign = vi.fn();
  vi.spyOn(window, "location", "get").mockReturnValue({
    href: base + chemin,
    pathname: chemin,
    origin: base,
    assign,
  } as unknown as Location);
  const parDefaut: Routes = {
    "GET /api/eroom": () => json(SESSION),
    "GET /api/salles": () => json(SALLES),
    "GET /api/salles/espace": () => json(DETAIL),
    "POST /api/eroom/mesure": () => json({ ...SESSION, pages: 3 }),
    ...routes,
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      appels.push({ url, init });
      const route = parDefaut[`${init?.method ?? "GET"} ${url}`];
      return route ? route() : json({}, 404);
    }),
  );
  vi.resetModules();
  await import("./lite");
  // la page a fini de se construire : liens des salles, fiches, ou message d'erreur
  await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
  await new Promise((fin) => setTimeout(fin, 0));
}

const alerte = () => document.querySelector("[role=alert]")?.textContent;
const compteur = () => document.querySelector("#meter")!.textContent;

// le module s'abonne à document et window à chaque import : on retire ses écouteurs entre deux tests
let ecouteurs: [EventTarget, string, EventListenerOrEventListenerObject][];
const ajouter = { document: document.addEventListener, window: window.addEventListener };

beforeEach(() => {
  ecouteurs = [];
  for (const [nom, cible] of [
    ["document", document],
    ["window", window],
  ] as const) {
    cible.addEventListener = function (
      this: EventTarget,
      type: string,
      ecouteur: EventListenerOrEventListenerObject | null,
      options?: boolean | AddEventListenerOptions,
    ) {
      if (!ecouteur) return;
      ecouteurs.push([this, type, ecouteur]);
      ajouter[nom].call(this, type, ecouteur, options);
    };
  }
  appels = [];
  rendu.casse = false;
  rendu.images = 0;
  mesure.octets = 2048;
  vi.stubGlobal("requestAnimationFrame", vi.fn());
  delete document.documentElement.dataset.eroomPalier;
});

afterEach(() => {
  for (const [cible, type, ecouteur] of ecouteurs) cible.removeEventListener(type, ecouteur);
  document.addEventListener = ajouter.document;
  window.addEventListener = ajouter.window;
  delete document.body.dataset.eroomPage;
});

describe("page légère EROOM", () => {
  it("liste les salles publiques de la rotonde, sans la salle secrète", async () => {
    await ouvrir("hub", "/");

    const liens = [...document.querySelectorAll("#rooms a")].map((a) => a.getAttribute("href"));
    expect(liens).toEqual(["/salle/espace"]);
  });

  it("affiche le poids de la page, de la session, et le lien vers la méthode", async () => {
    document.documentElement.dataset.eroomPalier = "T6";
    await ouvrir("hub", "/");

    expect(compteur()).toContain("Mémoire T6 · Page 2 Ko · Session 12 Ko · 3 page(s)");
    expect(document.querySelectorAll("#meter a")).toHaveLength(1);
    expect(document.querySelector("#meter a")!.getAttribute("href")).toBe("/memoire");
  });

  it("dessine la rotonde filaire et suit le redimensionnement de la fenêtre", async () => {
    await ouvrir("hub", "/");

    expect(rendu.images).toBe(1);
    expect(requestAnimationFrame).toHaveBeenCalledOnce();
    window.dispatchEvent(new Event("resize"));
    expect(document.querySelector<HTMLCanvasElement>("#scene")!.hidden).toBe(false);
  });

  it("cache la scène si WebGL est indisponible, sans bloquer le contenu", async () => {
    rendu.casse = true;
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    await ouvrir("hub", "/");

    expect(document.querySelector<HTMLCanvasElement>("#scene")!.hidden).toBe(true);
    expect(document.querySelectorAll("#rooms a")).toHaveLength(1);
  });

  it("ouvre une session quand le visiteur n'en a pas encore", async () => {
    let session = false;
    await ouvrir("hub", "/", {
      "GET /api/eroom": () => (session ? json(SESSION) : json({}, 401)),
      "POST /api/session": () => {
        session = true;
        return json({ active: true });
      },
    });

    expect(appels.map((a) => a.url)).toEqual(
      expect.arrayContaining(["/api/eroom", "/api/session", "/api/eroom"]),
    );
    expect(alerte()).toBeUndefined();
  });

  it("montre toutes les fiches d'une salle, en texte", async () => {
    await ouvrir("salle", "/salle/espace");

    expect(document.querySelector("h1")!.textContent).toBe("Espace");
    const fiche = document.querySelector("li")!.textContent;
    expect(fiche).toContain("2019 · Le trou noir");
    expect(fiche).toContain("Pourquoi c'est une réussite : La coopération.");
    expect(fiche).toContain("Par : EHT");
  });

  it.each([
    ["une adresse de salle invalide", "/salle/../x", {}, "Cette salle est introuvable."],
    [
      "une salle inconnue du serveur",
      "/salle/espace",
      { "GET /api/salles/espace": () => json({}, 404) },
      "Le serveur répond 404.",
    ],
    [
      "une session illisible",
      "/salle/espace",
      { "GET /api/eroom": () => json({}, 500) },
      "Lecture de session impossible (500).",
    ],
    [
      "une session impossible à créer",
      "/salle/espace",
      { "GET /api/eroom": () => json({}, 401), "POST /api/session": () => json({}, 503) },
      "Création de session impossible (503).",
    ],
  ])("signale %s", async (_cas, chemin, routes: Routes, message) => {
    await ouvrir("salle", chemin, routes);

    expect(alerte()).toBe(message);
  });

  it("met la jauge à jour à chaque nouvelle ressource chargée", async () => {
    let surveiller = () => {};
    vi.stubGlobal(
      "PerformanceObserver",
      class {
        constructor(rappel: () => void) {
          surveiller = rappel;
        }
        observe() {}
      },
    );
    await ouvrir("hub", "/");
    mesure.octets = 5 * 1024;

    surveiller();

    expect(compteur()).toContain("Page 5 Ko");
    expect(document.querySelectorAll("#meter a")).toHaveLength(1);
  });

  it("fonctionne sans PerformanceObserver (navigateurs anciens)", async () => {
    vi.stubGlobal("PerformanceObserver", undefined);
    await ouvrir("hub", "/");

    expect(compteur()).toContain("Page 2 Ko");
  });

  it("signale une panne réseau sans explication par un message générique", async () => {
    await ouvrir("hub", "/", {
      "GET /api/eroom": () => {
        throw "coupure";
      },
    });

    expect(alerte()).toBe("La page légère n'a pas pu être chargée.");
  });

  it.each([
    ["la rotonde", "hub" as const, "/", '<span id="meter"></span>'],
    ["une salle", "salle" as const, "/salle/espace", '<span id="meter"></span>'],
    ["une page sans jauge en erreur", "salle" as const, "/salle/x/y", ""],
  ])("tolère une page incomplète : %s", async (_cas, page, chemin, html) => {
    await ouvrir(page, chemin, {}, html);

    expect(document.body.textContent).not.toContain("Le serveur répond");
    expect(rendu.images).toBe(0);
  });

  describe("navigation", () => {
    const cliquer = (href: string, options: MouseEventInit = {}, attributs = "") => {
      document.body.insertAdjacentHTML(
        "beforeend",
        `<a id="lien" href="${href}" ${attributs}>x</a>`,
      );
      const lien = document.querySelector("#lien")!;
      const clic = new MouseEvent("click", { bubbles: true, cancelable: true, ...options });
      let empeche = false;
      // dernier écouteur : relève la décision du module, puis bloque la navigation (absente de jsdom)
      const relever = (e: Event) => {
        empeche = e.defaultPrevented;
        e.preventDefault();
      };
      window.addEventListener("click", relever, { once: true });
      lien.dispatchEvent(clic);
      lien.remove();
      return { defaultPrevented: empeche };
    };
    const mesures = () => appels.filter((a) => a.url === "/api/eroom/mesure");

    it("enregistre le poids de la page avant de suivre un lien interne", async () => {
      await ouvrir("hub", "/");

      const clic = cliquer("/salle/espace");

      expect(clic.defaultPrevented).toBe(true);
      await vi.waitFor(() =>
        expect(assign).toHaveBeenCalledWith("http://localhost:3000/salle/espace"),
      );
      expect(JSON.parse(String(mesures()[0]!.init!.body))).toEqual({ poids: 2048 });
    });

    it.each([
      ["un lien externe", "https://ailleurs.test/", {}, ""],
      ["un clic avec Ctrl", "/salle/espace", { ctrlKey: true }, ""],
      ["un clic du milieu", "/salle/espace", { button: 1 }, ""],
      ["un lien qui ouvre un onglet", "/salle/espace", {}, 'target="_blank"'],
      ["un téléchargement", "/salle/espace", {}, "download"],
    ])("laisse faire le navigateur pour %s", async (_cas, href, options, attributs) => {
      await ouvrir("hub", "/");

      const clic = cliquer(href, options, attributs);

      expect(clic.defaultPrevented).toBe(false);
      expect(mesures()).toHaveLength(0);
    });

    it("ignore un clic hors de tout lien", async () => {
      await ouvrir("hub", "/");

      document.body.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
      document.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));

      expect(mesures()).toHaveLength(0);
    });

    it("reste sur la page et l'explique si la mesure échoue", async () => {
      await ouvrir("hub", "/", { "POST /api/eroom/mesure": () => json({}, 500) });

      cliquer("/salle/espace");

      await vi.waitFor(() => expect(compteur()).toBe("Enregistrement EROOM impossible (500)."));
      expect(assign).not.toHaveBeenCalled();
    });

    it("refuse d'enregistrer une page dont le poids est inconnu", async () => {
      await ouvrir("hub", "/");
      mesure.octets = 0;

      cliquer("/salle/espace");

      await vi.waitFor(() =>
        expect(compteur()).toBe("Le poids de la page n'a pas pu être mesuré."),
      );
      expect(mesures()).toHaveLength(0);
    });

    it("affiche un message générique si la mesure échoue sans explication", async () => {
      await ouvrir("hub", "/", {
        "POST /api/eroom/mesure": () => {
          throw "coupure";
        },
      });

      cliquer("/salle/espace");

      await vi.waitFor(() => expect(compteur()).toBe("Mesure EROOM indisponible."));
    });

    it("ne plante pas si la jauge a disparu quand la mesure échoue", async () => {
      await ouvrir("hub", "/", { "POST /api/eroom/mesure": () => json({}, 500) });
      document.querySelector("#meter")!.remove();

      cliquer("/salle/espace");

      await vi.waitFor(() =>
        expect(fetch).toHaveBeenCalledWith("/api/eroom/mesure", expect.anything()),
      );
      expect(assign).not.toHaveBeenCalled();
    });

    it("envoie le poids par beacon quand on quitte la page autrement", async () => {
      const sendBeacon = vi.fn(() => true);
      vi.stubGlobal("navigator", { sendBeacon });
      await ouvrir("hub", "/");

      window.dispatchEvent(new Event("pagehide"));
      mesure.octets = 0;
      window.dispatchEvent(new Event("pagehide"));

      expect(sendBeacon).toHaveBeenCalledOnce();
      expect(sendBeacon).toHaveBeenCalledWith("/api/eroom/mesure", expect.any(Blob));
    });
  });
});
