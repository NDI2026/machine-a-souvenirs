import { describe, expect, it } from "vitest";
import {
  ROMAINS,
  indexAtlas,
  melangerPoses,
  pointPorte,
  poseSocle,
  poseSurRail,
  poseVersPorte,
  SOCLES_MAQUETTE,
  SOCLES_MAX,
  TABLEAUX,
  poseTableau,
  soclesUtilises,
} from "./salles";

describe("repères des maquettes", () => {
  it("numérote les salles en chiffres romains", () => {
    expect(ROMAINS.espace).toBe("II");
    expect(ROMAINS.zero).toBe("0");
  });

  it("retrouve la case d'un logo dans l'atlas", () => {
    expect(indexAtlas("planete")).toBe(0);
    expect(indexAtlas("zero")).toBe(6);
    expect(indexAtlas("inconnue")).toBe(0);
  });

  it("convertit la position des portes Blender → three.js", () => {
    expect(pointPorte("mobilite")).toEqual([10, 0, 0]);
    // la porte zéro est au fond de la rotonde (+Y Blender = -Z three)
    expect(pointPorte("zero", 10, 2)).toEqual([0, 2, -10]);
    // une salle sans porte connue est placée dans l'axe 0°, sans planter
    expect(pointPorte("atlantide")).toEqual([10, 0, 0]);
    expect(pointPorte("loisirs")).toEqual([-10, 0, 0]);
  });

  it("regarde la porte désignée depuis l'autre côté de la roue", () => {
    const pose = poseVersPorte("zero");
    expect(pose.position[2]).toBeGreaterThan(0);
    expect(pose.cible).toEqual([0, 1.5, -10]);
    expect(poseVersPorte("espace").cible[1]).toBe(2.9);
  });

  it("place la caméra côté allée, face au socle", () => {
    expect(poseSocle(-4.45, -16)).toEqual({
      position: [0.7, 1.7, -13.3],
      cible: [-4.45, 1.35, -16],
    });
    expect(poseSocle(4.45, -20).position[0]).toBe(-0.7);
  });

  it("interpole les poses et le rail", () => {
    const a = { position: [0, 0, 0], cible: [0, 0, -1] } as const;
    const b = { position: [2, 2, 2], cible: [0, 0, -3] } as const;
    const poses = [
      { position: [...a.position], cible: [...a.cible] },
      { position: [...b.position], cible: [...b.cible] },
    ] as Parameters<typeof poseSurRail>[0];
    expect(melangerPoses(poses[0]!, poses[1]!, 0.5).position).toEqual([1, 1, 1]);
    expect(poseSurRail(poses, 0)).toEqual(poses[0]);
    expect(poseSurRail(poses, 1).position).toEqual([2, 2, 2]);
    expect(poseSurRail(poses.slice(0, 1), 0.7)).toEqual(poses[0]);
    expect(() => poseSurRail([], 0)).toThrow(RangeError);
  });

  it("limite le nombre d'emplacements à 6 (3 de chaque côté)", () => {
    expect(soclesUtilises(3)).toBe(3);
    expect(soclesUtilises(12)).toBe(8);
    expect(soclesUtilises(-1)).toBe(0);
    expect(SOCLES_MAX).toBeLessThanOrEqual(SOCLES_MAQUETTE);
  });

  it("accroche les 6 tableaux de la salle zéro, 3 de chaque côté, et les regarde de face", () => {
    expect(TABLEAUX).toHaveLength(6);
    expect(TABLEAUX.filter((t) => t.cote === -1)).toHaveLength(3);
    for (const { cote, z } of TABLEAUX) {
      const pose = poseTableau(cote, z);
      // la caméra est du même côté que le tableau, mais à distance, et le vise
      expect(Math.sign(pose.position[0])).toBe(cote);
      expect(Math.abs(pose.cible[0])).toBeGreaterThan(Math.abs(pose.position[0]) + 3);
      expect(pose.cible[2]).toBe(z);
    }
  });
});
