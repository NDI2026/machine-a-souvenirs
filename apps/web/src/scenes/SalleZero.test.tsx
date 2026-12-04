import ReactThreeTestRenderer from "@react-three/test-renderer";
import type { Mesh, MeshBasicMaterial, PointLight } from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { archivesZero } from "../logic/archives";
import { TABLEAUX } from "../logic/salles";
import { uneOeuvre } from "../test/fixtures";
import { EcransArchives, EffetsCorruption, VERT_ZERO, etatCorruption } from "./SalleZero";

// Le post-traitement réel demande WebGL : on garde l'effet ASCII (piloté par la scène) et la liste.
const effets = vi.hoisted(() => ({
  ascii: { blendMode: { opacity: { value: 1 } } },
  glitch: null as null | { active: boolean },
}));
vi.mock("@react-three/postprocessing", async () => {
  const { useImperativeHandle } = await import("react");
  const rien = () => null;
  return {
    EffectComposer: ({ children }: { children: unknown }) => children,
    ASCII: ({ ref }: { ref: React.Ref<unknown> }) => {
      useImperativeHandle(ref, () => effets.ascii);
      return null;
    },
    Glitch: (props: { active: boolean }) => {
      effets.glitch = props;
      return null;
    },
    Bloom: rien,
    ChromaticAberration: rien,
    Noise: rien,
    Scanline: rien,
    ToneMapping: rien,
    Vignette: rien,
  };
});

/** Contexte 2D simulé (jsdom ne dessine pas) : on retient le texte écrit sur l'écran. */
function simulerCanvas() {
  const textes: string[] = [];
  const contexte = {
    createRadialGradient: () => ({ addColorStop: vi.fn() }),
    fillRect: vi.fn(),
    measureText: (t: string) => ({ width: t.length * 18 }),
    fillText: (t: string) => textes.push(t),
    font: "",
    textBaseline: "",
    fillStyle: "",
    shadowColor: "",
    shadowBlur: 0,
  };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    contexte as unknown as CanvasRenderingContext2D,
  );
  return textes;
}

type Rendu = Awaited<ReturnType<typeof ReactThreeTestRenderer.create>>;

describe("salle zéro", () => {
  let rendu: Rendu | undefined;

  afterEach(async () => {
    await rendu?.unmount();
    rendu = undefined;
    etatCorruption.mouvement = 1;
  });

  describe("EcransArchives", () => {
    let textes: string[];
    beforeEach(() => {
      textes = simulerCanvas();
    });

    const archives = archivesZero([uneOeuvre({ id: "a", titre: "Le premier iPhone" })]);

    it("accroche un écran par niche, face au couloir", async () => {
      rendu = await ReactThreeTestRenderer.create(<EcransArchives archives={archives} actif={0} />);

      const ecrans = rendu.scene.children;
      expect(ecrans).toHaveLength(TABLEAUX.length);
      const [gauche, droite] = [ecrans[0]!.instance, ecrans[1]!.instance];
      expect(Math.sign(gauche.position.x)).toBe(TABLEAUX[0]!.cote);
      expect(gauche.rotation.y).toBeCloseTo(TABLEAUX[0]!.cote < 0 ? Math.PI / 2 : -Math.PI / 2);
      expect(droite.position.z).toBe(TABLEAUX[1]!.z);
    });

    it("affiche la fiche de l'archive en vert phosphore, et éclaire l'écran actif", async () => {
      rendu = await ReactThreeTestRenderer.create(<EcransArchives archives={archives} actif={0} />);
      await rendu.advanceFrames(1, 0.05);

      expect(textes.some((t) => t.includes("iPhone") || t.includes("IPHONE"))).toBe(true);
      const lumieres = rendu.scene.findAll((n) => n.type === "PointLight");
      const intensites = lumieres.map((n) => (n.instance as PointLight).intensity);
      expect(intensites[0]).toBeGreaterThan(intensites[1]!);
      const ecran = rendu.scene.findAll((n) => n.type === "Mesh")[1]!.instance as Mesh;
      expect((ecran.material as MeshBasicMaterial).toneMapped).toBe(false);
    });

    it("fait grésiller les écrans en les redessinant de temps en temps", async () => {
      rendu = await ReactThreeTestRenderer.create(<EcransArchives archives={archives} actif={0} />);
      await rendu.advanceFrames(1, 0.05);
      const apresPremierDessin = textes.length;

      await rendu.advanceFrames(2, 0.05);
      expect(textes.length).toBe(apresPremierDessin);

      await rendu.advanceFrames(40, 0.1);
      expect(textes.length).toBeGreaterThan(apresPremierDessin);
    });
  });

  describe("EffetsCorruption", () => {
    beforeEach(() => {
      effets.ascii.blendMode.opacity.value = 1;
    });

    it("décompose la salle en ASCII quand on se déplace", async () => {
      etatCorruption.mouvement = 1;
      rendu = await ReactThreeTestRenderer.create(<EffetsCorruption animationsReduites />);

      await rendu.advanceFrames(30, 0.05);

      expect(effets.ascii.blendMode.opacity.value).toBeGreaterThan(0.95);
    });

    it("laisse voir l'archive, à demi décomposée, quand on s'arrête devant", async () => {
      etatCorruption.mouvement = 0;
      rendu = await ReactThreeTestRenderer.create(<EffetsCorruption animationsReduites />);

      await rendu.advanceFrames(40, 0.05);

      expect(effets.ascii.blendMode.opacity.value).toBeCloseTo(0.55, 2);
    });

    it("coupe les glitchs si les animations sont réduites", async () => {
      rendu = await ReactThreeTestRenderer.create(<EffetsCorruption animationsReduites />);
      expect(effets.glitch?.active).toBe(false);

      await rendu.update(<EffetsCorruption animationsReduites={false} />);
      expect(effets.glitch?.active).toBe(true);
    });

    it("envoie des rafales de corruption même à l'arrêt", async () => {
      etatCorruption.mouvement = 0;
      rendu = await ReactThreeTestRenderer.create(<EffetsCorruption animationsReduites={false} />);
      let maximum = 0;

      for (let i = 0; i < 200; i++) {
        await rendu.advanceFrames(1, 0.05);
        maximum = Math.max(maximum, effets.ascii.blendMode.opacity.value);
      }

      expect(maximum).toBeGreaterThan(0.7);
    });
  });

  it("expose le vert phosphore de la salle", () => {
    expect(VERT_ZERO).toBe("#22c55e");
  });
});
