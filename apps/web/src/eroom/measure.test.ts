import { afterEach, describe, expect, it, vi } from "vitest";
import { mesurerPage } from "./measure";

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
    vi.stubGlobal(
      "performance",
      {
        getEntriesByType: vi.fn((type: string) =>
          type === "navigation" ? [navigation] : ressources,
        ),
      },
    );

    const mesure = mesurerPage();

    expect(mesure.octets).toBe(160);
    expect(mesure.ressources.map(({ nom }) => nom)).toEqual([
      "/salle/espace",
      "/assets/cached.js",
      "/assets/fallback.css",
      "/api/eroom",
    ]);
  });
});
