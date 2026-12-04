import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import {
  ARRIVEE,
  CADRAGE,
  DUREE_SORTIE,
  hochement,
  lisse,
  planAccueil,
  presenceFortuna,
  salut,
  suivreTrajet,
  trajetSortie,
} from "./intro";

const ENTREE = {
  position: [0, 1.7, 9.2] as [number, number, number],
  cible: [0, 1.55, 0] as [number, number, number],
};

describe("lisse", () => {
  it("part de 0, arrive à 1 et passe par le milieu", () => {
    expect(lisse(0)).toBe(0);
    expect(lisse(1)).toBe(1);
    expect(lisse(0.5)).toBeCloseTo(0.5);
  });

  it("démarre et freine en douceur", () => {
    expect(lisse(0.05)).toBeLessThan(0.01);
    expect(1 - lisse(0.95)).toBeLessThan(0.01);
  });
});

describe("vol d'arrivée", () => {
  it("part sous la coupole, les yeux vers les étoiles", () => {
    const position = new Vector3();
    const regard = new Vector3();

    suivreTrajet(ARRIVEE, 0, false, position, regard);

    expect(position.y).toBeGreaterThan(7);
    expect(regard.y).toBeGreaterThan(position.y);
  });

  it("finit face à Fortuna, à hauteur d'yeux, et le signale", () => {
    const position = new Vector3();
    const regard = new Vector3();

    const fini = suivreTrajet(ARRIVEE, ARRIVEE.duree, false, position, regard);

    expect(fini).toBe(true);
    expect(position.y).toBeCloseTo(1.62);
    expect(regard.distanceTo(CADRAGE)).toBeLessThan(1e-6);
  });

  it("n'est pas terminé à mi-chemin", () => {
    expect(suivreTrajet(ARRIVEE, ARRIVEE.duree / 2, false, new Vector3(), new Vector3())).toBe(
      false,
    );
  });

  it("saute directement à la fin si les animations sont réduites", () => {
    const position = new Vector3();

    const fini = suivreTrajet(ARRIVEE, 0, true, position, new Vector3());

    expect(fini).toBe(true);
    expect(position.distanceTo(ARRIVEE.positions.getPoint(1))).toBeLessThan(1e-6);
  });
});

describe("plan d'accueil", () => {
  it("commence là où le vol s'est arrêté, cadré sur Fortuna", () => {
    const position = new Vector3();
    const regard = new Vector3();

    planAccueil(0, 0, true, position, regard);

    expect(position.distanceTo(ARRIVEE.positions.getPoint(1))).toBeLessThan(1e-6);
    expect(regard).toEqual(CADRAGE);
  });

  it("avance doucement vers elle, sans dépasser 35 cm", () => {
    const depart = ARRIVEE.positions.getPoint(1);
    const apres = (s: number) => {
      const p = new Vector3();
      planAccueil(s, 0, true, p, new Vector3());
      return depart.distanceTo(p);
    };

    expect(apres(8)).toBeCloseTo(0.175);
    expect(apres(16)).toBeCloseTo(0.35);
    expect(apres(60)).toBeCloseTo(0.35);
  });

  it("respire légèrement quand les animations sont permises", () => {
    const fixe = new Vector3();
    const vivant = new Vector3();

    planAccueil(0, 3, true, fixe, new Vector3());
    planAccueil(0, 3, false, vivant, new Vector3());

    expect(vivant.distanceTo(fixe)).toBeGreaterThan(0);
    expect(vivant.distanceTo(fixe)).toBeLessThan(0.08);
  });
});

describe("sortie", () => {
  it("recule depuis la caméra actuelle jusqu'à l'entrée de la rotonde", () => {
    const depart = new Vector3(-0.7, 1.6, 6.9);
    const regardDepart = new Vector3(0, 1.2, 5);
    const trajet = trajetSortie(depart, regardDepart, ENTREE);
    const position = new Vector3();
    const regard = new Vector3();

    suivreTrajet(trajet, 0, false, position, regard);
    expect(position.distanceTo(depart)).toBeLessThan(1e-6);
    expect(regard.distanceTo(regardDepart)).toBeLessThan(1e-6);

    expect(suivreTrajet(trajet, DUREE_SORTIE, false, position, regard)).toBe(true);
    expect(position.distanceTo(new Vector3(...ENTREE.position))).toBeLessThan(1e-6);
    expect(regard.distanceTo(new Vector3(...ENTREE.cible))).toBeLessThan(1e-6);
  });

  it("copie le point de départ : la caméra peut bouger ensuite", () => {
    const depart = new Vector3(1, 2, 3);
    const trajet = trajetSortie(depart, new Vector3(), ENTREE);

    depart.set(9, 9, 9);

    expect(trajet.positions.getPoint(0).distanceTo(new Vector3(1, 2, 3))).toBeLessThan(1e-6);
  });
});

describe("presenceFortuna", () => {
  it("est absente hors de l'intro", () => {
    expect(presenceFortuna(null, 0)).toEqual({ visible: false, opacite: 0 });
  });

  it.each(["arrivee", "accueil"] as const)("est pleinement là pendant l'étape %s", (etape) => {
    expect(presenceFortuna(etape, 42)).toEqual({ visible: true, opacite: 1 });
  });

  it("s'efface en fondu pendant la sortie, puis disparaît", () => {
    expect(presenceFortuna("sortie", 0.5)).toEqual({ visible: true, opacite: 1 });
    const milieu = presenceFortuna("sortie", 1.4);
    expect(milieu.visible).toBe(true);
    expect(milieu.opacite).toBeGreaterThan(0);
    expect(milieu.opacite).toBeLessThan(1);
    expect(presenceFortuna("sortie", DUREE_SORTIE * 0.6).opacite).toBe(0);
    expect(presenceFortuna("sortie", DUREE_SORTIE).visible).toBe(false);
  });
});

describe("gestes de Fortuna", () => {
  it("hoche la tête au début de chaque réplique", () => {
    expect(hochement("accueil", 0.35, false)).toBeCloseTo(0.07);
    expect(hochement("accueil", 0, false)).toBe(0);
    expect(hochement("accueil", 0.8, false)).toBe(0);
    expect(hochement("accueil", -1, false)).toBe(0);
  });

  it("ne hoche pas la tête hors de l'accueil ni en mouvement réduit", () => {
    expect(hochement("arrivee", 0.35, false)).toBe(0);
    expect(hochement(null, 0.35, false)).toBe(0);
    expect(hochement("accueil", 0.35, true)).toBe(0);
  });

  it("salue de la main sur la première réplique seulement", () => {
    expect(salut("accueil", 0, 0.8, false)).toBeCloseTo(1);
    expect(salut("accueil", 0, 1.7, false)).toBe(0);
    expect(salut("accueil", 0, -0.1, false)).toBe(0);
    expect(salut("accueil", 1, 0.8, false)).toBe(0);
  });

  it("ne salue ni pendant le vol ni en mouvement réduit", () => {
    expect(salut("arrivee", 0, 0.8, false)).toBe(0);
    expect(salut("accueil", 0, 0.8, true)).toBe(0);
  });
});
