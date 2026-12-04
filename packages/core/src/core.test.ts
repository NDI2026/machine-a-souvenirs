import { describe, expect, it } from "vitest";
import { creerCryptoRng, seqRng } from "./rng";
import {
  NB_CASES,
  PAS,
  ROUE,
  SALLES_ROUE,
  caseSousBille,
  casesDeSalle,
  couleurCase,
  easeOutCubic,
  ecartAngulaire,
  etatBille,
  lisser,
  normaliser,
  planifierLancer,
  probabilite,
  rotationRoue,
  tirer,
} from "./roulette";


describe("rng", () => {
  it("seqRng rejoue la séquence modulo la borne", () => {
    const rng = seqRng([1, 9, -1]);
    expect([rng(7), rng(7), rng(7), rng(7)]).toEqual([1, 2, 6, 1]);
  });

  it("seqRng refuse une séquence vide", () => {
    expect(() => seqRng([])).toThrow(RangeError);
  });

  it("refuse une borne invalide", () => {
    expect(() => seqRng([1])(0)).toThrow(RangeError);
    expect(() => seqRng([1])(2.5)).toThrow(RangeError);
  });

  it("creerCryptoRng délègue à randomInt", () => {
    const appels: number[] = [];
    const rng = creerCryptoRng((max) => {
      appels.push(max);
      return max - 1;
    });
    expect(rng(7)).toBe(6);
    expect(appels).toEqual([7]);
    expect(() => rng(-1)).toThrow(RangeError);
  });
});

describe("roulette", () => {
  it("a 37 cases, la 0 est le zéro de la salle secrète", () => {
    expect(NB_CASES).toBe(37);
    expect(ROUE[0]).toBe("zero");
    expect(couleurCase(0)).toBe("vert");
  });

  it("donne 6 cases à chaque salle, dont 3 rouges et 3 noires", () => {
    for (const salle of SALLES_ROUE.filter((s) => s !== "zero")) {
      const cases = casesDeSalle(salle);
      expect(cases).toHaveLength(6);
      expect(cases.filter((i) => couleurCase(i) === "rouge")).toHaveLength(3);
      expect(probabilite(salle)).toBeCloseTo(6 / 37, 9);
    }
    expect(probabilite("zero")).toBeCloseTo(1 / 37, 9);
    expect(probabilite("inconnue")).toBe(0);
  });

  it("ne met jamais deux logos identiques à moins de 3 cases", () => {
    for (let i = 1; i < NB_CASES; i++) {
      for (let d = 1; d <= 3 && i + d < NB_CASES; d++) expect(ROUE[i]).not.toBe(ROUE[i + d]);
    }
  });

  it("compte les cases d'une salle sans tableau intermédiaire", () => {
    expect(casesDeSalle("inconnue")).toEqual([]);
    expect(probabilite("inconnue")).toBe(0);
    expect(probabilite("planete")).toBeCloseTo(6 / 37, 9);
  });

  it("ne laisse pas muter la liste des cases d'une salle", () => {
    expect(Object.isFrozen(casesDeSalle("zero"))).toBe(true);
  });

  it("alterne rouge et noir", () => {
    expect(couleurCase(1)).toBe("rouge");
    expect(couleurCase(2)).toBe("noir");
    expect(couleurCase(36)).toBe("noir");
    expect(() => couleurCase(37)).toThrow(RangeError);
  });

  it("tire la case donnée par le rng", () => {
    expect(tirer(seqRng([6]))).toEqual({ index: 6, salle: "espace" });
    expect(tirer(seqRng([0]))).toEqual({ index: 0, salle: "zero" });
    expect(tirer(seqRng([37]))).toEqual({ index: 0, salle: "zero" });
  });

  it("normalise les angles", () => {
    expect(normaliser(-PAS)).toBeCloseTo(Math.PI * 2 - PAS, 9);
    expect(normaliser(Math.PI * 4 + 1)).toBeCloseTo(1, 9);
    expect(ecartAngulaire(Math.PI * 2 - 0.1)).toBeCloseTo(-0.1, 9);
    expect(ecartAngulaire(0.1)).toBeCloseTo(0.1, 9);
  });

  it("easeOutCubic et lisser sont bornés et croissants", () => {
    for (const f of [easeOutCubic, lisser]) {
      expect(f(-1)).toBe(0);
      expect(f(0)).toBe(0);
      expect(f(1)).toBe(1);
      expect(f(2)).toBe(1);
      expect(f(0.6)).toBeGreaterThan(f(0.4));
    }
  });

  it("refuse un index de case invalide", () => {
    expect(() => planifierLancer(37, 0, 0)).toThrow(RangeError);
    expect(() => planifierLancer(-1, 0, 0)).toThrow(RangeError);
    expect(() => planifierLancer(1.5, 0, 0)).toThrow(RangeError);
  });
});

describe("animation de la bille", () => {
  const departs: [number, number, number][] = [
    [0, 0, 0.5],
    [1.3, -2, 0],
    [-7.2, 40, 1],
    [42, 3.1, 0.25],
  ];

  it.each(Array.from({ length: NB_CASES }, (_, i) => i))(
    "fait tomber la bille dans la case %i, quel que soit le départ",
    (index) => {
      for (const [roue, bille, alea] of departs) {
        const plan = planifierLancer(index, roue, bille, alea);
        const fin = etatBille(plan, plan.temps.duree);
        expect(fin.phase).toBe("repos");
        expect(fin.descente).toBe(1);
        expect(caseSousBille(fin)).toBe(index);
        // et elle reste dans sa case en tournant avec le cylindre
        expect(caseSousBille(etatBille(plan, plan.temps.rebonds + 0.01))).toBe(index);
      }
    },
  );

  it("enchaîne les cinq phases dans l'ordre", () => {
    const plan = planifierLancer(3, 0, 0);
    const phases = [0.1, 1, 4, 5, 6].map((t) => etatBille(plan, t).phase);
    expect(phases).toEqual(["lancer", "piste", "chute", "rebonds", "repos"]);
  });

  it("ne téléporte jamais la bille (mouvement continu)", () => {
    const plan = planifierLancer(17, 0.4, 2, 0.7);
    const pos = (t: number) => {
      const e = etatBille(plan, t);
      const r = 2.55 - 0.85 * e.descente;
      return [r * Math.sin(e.angleBille), -r * Math.cos(e.angleBille)] as const;
    };
    for (let t = 0; t < plan.temps.duree; t += 0.01) {
      const [x1, z1] = pos(t);
      const [x2, z2] = pos(t + 0.01);
      expect(Math.hypot(x2 - x1, z2 - z1)).toBeLessThan(0.6);
    }
  });

  it("le cylindre ralentit jusqu'à l'arrêt", () => {
    const plan = planifierLancer(5, 0, 0);
    const fin = plan.temps.duree;
    expect(rotationRoue(plan, fin + 3)).toBeCloseTo(rotationRoue(plan, fin), 9);
    const v1 = rotationRoue(plan, 1) - rotationRoue(plan, 0.9);
    const v2 = rotationRoue(plan, 6) - rotationRoue(plan, 5.9);
    expect(v2).toBeLessThan(v1);
    expect(rotationRoue(plan, -1)).toBe(0);
  });

  it("fait rebondir la bille seulement pendant les rebonds", () => {
    const plan = planifierLancer(8, 0, 0);
    expect(etatBille(plan, 2).rebond).toBe(0);
    expect(etatBille(plan, 6.2).rebond).toBe(0);
    const max = Math.max(...[4.7, 4.8, 4.9, 5].map((t) => etatBille(plan, t).rebond));
    expect(max).toBeGreaterThan(0.2);
  });
});
