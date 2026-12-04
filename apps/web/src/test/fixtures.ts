import type { OeuvrePublique, Salle } from "@mas/content";
import { act } from "@testing-library/react";
import { vi } from "vitest";
import type { SalleDetaillee } from "../api";

/** Données de test partagées par les tests de l'interface web. */

export function uneOeuvre(surcharge: Partial<OeuvrePublique> = {}): OeuvrePublique {
  return {
    id: "jwst-2021",
    salle: "espace",
    annee: 2021,
    titre: "Le télescope spatial James Webb",
    statut: "reel",
    auteurs: "NASA, ESA et CSA",
    resume: "Le plus grand télescope jamais envoyé dans l'espace.",
    description: "Lancé le 25 décembre 2021 par une fusée Ariane 5.",
    pourquoi: "Il remonte le temps jusqu'aux débuts de l'univers.",
    quiz: [],
    carte: { rarete: "legendaire", impact: 9, audace: 10, eco: 5 },
    alt: "Un télescope au grand miroir doré.",
    aVerifier: false,
    ...surcharge,
  };
}

export function uneSalle(surcharge: Partial<Salle> = {}): Salle {
  return {
    id: "espace",
    nom: "L'Espace",
    couleur: "#1E3A5F",
    intro: "Au-delà du ciel.",
    machine: "roulette",
    secrete: false,
    ...surcharge,
  };
}

export function uneSalleDetaillee(
  oeuvres: OeuvrePublique[],
  surcharge: Partial<Salle> = {},
): SalleDetaillee {
  return { ...uneSalle(surcharge), oeuvres };
}

/** Remplace fetch par une réponse JSON (ou une erreur HTTP si `statut` n'est pas 2xx). */
export function simulerFetch(corps: unknown, statut = 200) {
  const fetchSimule = vi.fn(() => Promise.resolve(Response.json(corps, { status: statut })));
  vi.stubGlobal("fetch", fetchSimule);
  return fetchSimule;
}

/** Laisse les promesses en attente (API simulée) se résoudre dans un act(). */
export const terminerPromesses = () => act(() => Promise.resolve());
