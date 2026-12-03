import { describe, expect, it } from "vitest";
import { ROUE, seqRng } from "@mas/core";
import { creerRouletteService } from "./roulette.service";
import { museeService, type MuseeService } from "./musee.service";

const CASE_ESPACE = ROUE.indexOf("espace");

describe("service roulette", () => {
  it("renvoie le nom de la salle tirée", () => {
    expect(creerRouletteService(seqRng([CASE_ESPACE]), museeService).tirer()).toEqual({
      case: CASE_ESPACE,
      salle: "espace",
      nom: "Espace",
    });
  });

  it("garde l'identifiant comme nom si la salle n'est pas dans le catalogue", () => {
    const museeVide: MuseeService = { ...museeService, trouverSalle: () => undefined };
    expect(creerRouletteService(seqRng([CASE_ESPACE]), museeVide).tirer().nom).toBe("espace");
  });
});
