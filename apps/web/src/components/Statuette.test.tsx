import ReactThreeTestRenderer from "@react-three/test-renderer";
import type { Group, Mesh, MeshStandardMaterial } from "three";
import { afterEach, describe, expect, it } from "vitest";
import { ARTEFACTS } from "@mas/content";
import { Statuette } from "./Statuette";

type Rendu = Awaited<ReturnType<typeof ReactThreeTestRenderer.create>>;

describe("Statuette", () => {
  let rendu: Rendu | undefined;
  afterEach(async () => {
    await rendu?.unmount();
    rendu = undefined;
  });

  const racine = () => rendu!.scene.children[0]!.instance as Group;
  const maillages = () =>
    rendu!.scene.findAll((n) => n.type === "Mesh").map((n) => n.instance as Mesh);

  it.each(ARTEFACTS)("sculpte « %s » dans le volume du socle", async (type) => {
    rendu = await ReactThreeTestRenderer.create(<Statuette type={type} />);

    expect(racine().name).toBe(`Statuette:${type}`);
    expect(maillages().length).toBeGreaterThan(1);
    racine().updateMatrixWorld(true);
    for (const m of maillages()) {
      const p = m.getWorldPosition(m.position.clone());
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThan(0.7);
      expect(Math.hypot(p.x, p.z)).toBeLessThan(0.35);
    }
  });

  it("fait briller les matières lumineuses (plasma, écran…)", async () => {
    rendu = await ReactThreeTestRenderer.create(<Statuette type="tokamak" />);

    const lueurs = maillages().filter(
      (m) => (m.material as MeshStandardMaterial).emissiveIntensity > 0,
    );
    expect(lueurs.length).toBeGreaterThan(0);
  });

  it("montre une forme provisoire sans thème", async () => {
    rendu = await ReactThreeTestRenderer.create(<Statuette />);

    expect(racine().name).toBe("Statuette:provisoire");
    expect(maillages()).toHaveLength(1);
  });

  it("tourne lentement sur son présentoir, sauf en mouvement réduit", async () => {
    rendu = await ReactThreeTestRenderer.create(<Statuette type="globe" />);
    await rendu.advanceFrames(10, 0.1);
    expect(racine().rotation.y).toBeCloseTo(0.35);

    await rendu.update(<Statuette type="globe" animationsReduites />);
    await rendu.advanceFrames(10, 0.1);
    expect(racine().rotation.y).toBeCloseTo(0.35);
  });
});
