import { describe, expect, it, vi } from "vitest";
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

  it("ouvre une session anonyme, sans rien envoyer sur le visiteur", async () => {
    const fetchSimule = simulerFetch({ active: true });

    await expect(api.session()).resolves.toEqual({ active: true });
    expect(fetchSimule).toHaveBeenCalledWith("/api/session", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
    });
  });

  it("relit la session courante", async () => {
    const fetchSimule = simulerFetch({ active: true });

    await expect(api.moi()).resolves.toEqual({ active: true });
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
    ["POST", () => api.sortie(), "POST /api/visite/sortie → 500"],
    ["POST", () => api.repondre("x"), "POST /api/fortuna/reponse → 500"],
  ])("rejette une réponse HTTP en erreur (%s)", async (_methode, appel, message) => {
    simulerFetch({ erreur: "panne" }, 500);

    await expect(appel()).rejects.toThrow(message);
  });
});

describe("api Fortuna", () => {
  const sansContenu = () => {
    const fetchSimule = vi.fn(() => Promise.resolve(new Response(null, { status: 204 })));
    vi.stubGlobal("fetch", fetchSimule);
    return fetchSimule;
  };

  it("signale l'entrée dans une salle", async () => {
    const fetchSimule = sansContenu();

    await expect(api.entree("espace")).resolves.toBeUndefined();
    expect(fetchSimule).toHaveBeenCalledWith("/api/visite/entree", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ salleId: "espace" }),
    });
  });

  it("au retour au hall : la question, ou null s'il n'y en a pas", async () => {
    const question = { salleId: "espace", nomSalle: "Espace", question: "?", oeuvres: [] };
    simulerFetch(question);
    await expect(api.sortie()).resolves.toEqual(question);
    sansContenu();
    await expect(api.sortie()).resolves.toBeNull();
  });

  it("envoie la réponse et renvoie le verdict", async () => {
    const verdict = { verdict: "juste", points_couverts: [], points_manquants: [], feedback: "!" };
    const fetchSimule = simulerFetch(verdict);

    await expect(api.repondre("en 2021")).resolves.toEqual({ type: "verdict", verdict });
    expect(fetchSimule).toHaveBeenCalledWith(
      "/api/fortuna/reponse",
      expect.objectContaining({ body: JSON.stringify({ texte: "en 2021" }) }),
    );
  });

  it.each([
    [
      400,
      { erreur: "Écrivez au moins un mot" },
      { type: "refus", message: "Écrivez au moins un mot" },
    ],
    [413, { erreur: "Trop long" }, { type: "refus", message: "Trop long" }],
    [429, { erreur: "Trop de requêtes" }, { type: "pause" }],
    [409, { erreur: "Aucune question" }, { type: "sans_question" }],
  ])("traduit le statut %i", async (statut, corps, attendu) => {
    simulerFetch(corps, statut);
    await expect(api.repondre("x")).resolves.toEqual(attendu);
  });

  it("rejette un refus sans message lisible", async () => {
    simulerFetch({ erreur: 42 }, 400);
    await expect(api.repondre("x")).rejects.toThrow("→ 400");
  });
});
