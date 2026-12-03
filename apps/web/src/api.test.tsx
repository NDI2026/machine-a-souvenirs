import { describe, expect, it } from "vitest";
import { api } from "./api";
import { simulerFetch, uneSalle, uneSalleDetaillee } from "./test/fixtures";

describe("api", () => {
  it("liste les salles avec un GET", async () => {
    const fetchSimule = simulerFetch([uneSalle()]);

    await expect(api.salles()).resolves.toEqual([uneSalle()]);
    expect(fetchSimule).toHaveBeenCalledWith("/api/salles", undefined);
  });

  it("encode l'identifiant de la salle demandée", async () => {
    const fetchSimule = simulerFetch(uneSalleDetaillee([]));

    await api.salle("a b/c");

    expect(fetchSimule).toHaveBeenCalledWith("/api/salles/a%20b%2Fc", undefined);
  });

  it("ouvre une session en postant le pseudo en JSON", async () => {
    const fetchSimule = simulerFetch({ pseudo: "Ada" });

    await expect(api.session("Ada")).resolves.toEqual({ pseudo: "Ada" });
    expect(fetchSimule).toHaveBeenCalledWith("/api/session", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ pseudo: "Ada" }),
    });
  });

  it("relit la session courante", async () => {
    const fetchSimule = simulerFetch({ pseudo: "Ada" });

    await expect(api.moi()).resolves.toEqual({ pseudo: "Ada" });
    expect(fetchSimule).toHaveBeenCalledWith("/api/me", undefined);
  });

  it("lance la roulette avec un POST", async () => {
    const tirage = { case: 7, salle: "espace", nom: "L'Espace" };
    const fetchSimule = simulerFetch(tirage);

    await expect(api.roulette()).resolves.toEqual(tirage);
    expect(fetchSimule).toHaveBeenCalledWith(
      "/api/roulette",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it.each([
    ["GET", () => api.salles(), "GET /api/salles → 500"],
    ["POST", () => api.roulette(), "POST /api/roulette → 500"],
  ])("rejette une réponse HTTP en erreur (%s)", async (_methode, appel, message) => {
    simulerFetch({ erreur: "panne" }, 500);

    await expect(appel()).rejects.toThrow(message);
  });
});
