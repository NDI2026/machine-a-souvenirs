import { afterEach, describe, expect, it, vi } from "vitest";
import { corpsMesure, mesurerPage } from "./measure";

afterEach(() => vi.unstubAllGlobals());

describe("mesurerPage", () => {
  it("additionne les tailles compressées, y compris depuis le cache, sans le beacon", () => {
    const navigation = { encodedBodySize: 100 } as PerformanceNavigationTiming;
    const ressources = [
      {
        name: "https://museum.test/assets/cached.js",
        encodedBodySize: 30,
        transferSize: 0,
        initiatorType: "script",
        entryType: "resource",
      },
      {
        name: "https://museum.test/assets/fallback.css",
        encodedBodySize: 0,
        transferSize: 20,
        initiatorType: "link",
        entryType: "resource",
      },
      {
        name: "https://museum.test/api/eroom",
        encodedBodySize: 10,
        transferSize: 12,
        initiatorType: "fetch",
        entryType: "resource",
      },
      {
        name: "https://museum.test/api/eroom/mesure",
        encodedBodySize: 40,
        transferSize: 42,
        initiatorType: "fetch",
        entryType: "resource",
      },
    ] as PerformanceResourceTiming[];

    vi.stubGlobal("window", {
      location: { href: "https://museum.test/salle/espace", pathname: "/salle/espace" },
    });
    vi.stubGlobal("performance", {
      getEntriesByType: vi.fn((type: string) =>
        type === "navigation" ? [navigation] : ressources,
      ),
    });

    const mesure = mesurerPage();

    expect(mesure.octets).toBe(160);
    expect(mesure.ressources.map(({ nom }) => nom)).toEqual([
      "/salle/espace",
      "/assets/cached.js",
      "/assets/fallback.css",
      "/api/eroom",
    ]);
  });

  it("se rabat sur la taille transférée puis décodée, et ignore ce qui ne pèse rien", () => {
    const ressources = [
      {
        name: "/a.js",
        encodedBodySize: 0,
        transferSize: 0,
        decodedBodySize: 70,
        initiatorType: "",
        entryType: "resource",
      },
      {
        name: "/vide.css",
        encodedBodySize: 0,
        transferSize: 0,
        decodedBodySize: 0,
        initiatorType: "link",
        entryType: "resource",
      },
      { name: "/marque", encodedBodySize: 5, entryType: "mark" },
    ] as unknown as PerformanceResourceTiming[];
    vi.stubGlobal("window", {
      location: { href: "https://museum.test/", pathname: "/" },
    });
    vi.stubGlobal("performance", {
      getEntriesByType: (type: string) => (type === "navigation" ? [] : ressources),
    });

    const mesure = mesurerPage();

    expect(mesure).toEqual({
      octets: 70,
      ressources: [{ nom: "/a.js", octets: 70, type: "ressource" }],
    });
  });

  it.each([
    ["transférée", { encodedBodySize: 0, transferSize: 300 }, 300],
    ["décodée", { encodedBodySize: 0, transferSize: 0, decodedBodySize: 900 }, 900],
    ["inconnue", { encodedBodySize: 0, transferSize: 0, decodedBodySize: 0 }, 0],
  ])("compte le document par sa taille %s", (_cas, navigation, attendu) => {
    vi.stubGlobal("window", {
      location: { href: "https://museum.test/", pathname: "/" },
    });
    vi.stubGlobal("performance", {
      getEntriesByType: (type: string) => (type === "navigation" ? [navigation] : []),
    });

    expect(mesurerPage().octets).toBe(attendu);
  });
});

describe("corpsMesure", () => {
  const page = (numero?: string) =>
    vi.stubGlobal("document", { documentElement: { dataset: { eroomNumero: numero } } });

  it("joint le numéro de page inscrit par le serveur", () => {
    page("4");
    expect(JSON.parse(corpsMesure(3_900))).toEqual({ poids: 3_900, numero: 4 });
  });

  it("n'envoie que le poids sans numéro valide", () => {
    page();
    expect(JSON.parse(corpsMesure(3_900))).toEqual({ poids: 3_900 });
    page("abc");
    expect(JSON.parse(corpsMesure(3_900))).toEqual({ poids: 3_900 });
  });
});
