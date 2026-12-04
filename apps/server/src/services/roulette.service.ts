import { tirer, type Rng } from "@mas/core";
import type { ResultatTirage } from "../models/roulette.model";
import type { MuseeService } from "./musee.service";

export interface RouletteService {
  /** Le serveur décide toujours du résultat : le client ne fait qu'animer. */
  tirer(): ResultatTirage;
}

export function creerRouletteService(rng: Rng, musee: MuseeService): RouletteService {
  return {
    tirer() {
      const { index, salle } = tirer(rng);
      return { case: index, salle, nom: musee.trouverSalle(salle)?.nom ?? salle };
    },
  };
}
