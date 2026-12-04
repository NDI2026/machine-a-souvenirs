import { Children, isValidElement, type ReactElement, type ReactNode } from "react";
import { act, render } from "@testing-library/react";
import ReactThreeTestRenderer from "@react-three/test-renderer";
import { PerspectiveCamera } from "three";
import { describe, expect, it, vi } from "vitest";
import { HubCanvas } from "./Hub";
import { RoomScene } from "./RoomScene";

// jsdom n'a pas WebGL : on relève ce que chaque page confie au <Canvas>, sans le dessiner
const canvas = vi.hoisted(() => ({ dpr: null as unknown, contenu: null as ReactNode }));
vi.mock("@react-three/fiber", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@react-three/fiber")>()),
  Canvas: ({ dpr, children }: { dpr: unknown; children: ReactNode }) => {
    canvas.dpr = dpr;
    canvas.contenu = children;
    return null;
  },
}));
vi.mock("@react-three/drei", () => ({
  PerformanceMonitor: () => null,
  Environment: () => null,
  Lightformer: () => null,
  OrbitControls: () => null,
  Sparkles: () => null,
  useGLTF: Object.assign(() => ({ scene: null }), { preload: () => undefined }),
}));

type Composant = { name?: string; displayName?: string; render?: Composant; type?: Composant };
/** Nom d'un composant, y compris derrière memo() ou forwardRef(). */
function nomComposant(c: Composant | undefined): string | undefined {
  if (!c) return undefined;
  return c.displayName || c.name || nomComposant(c.render) || nomComposant(c.type);
}
const nomDe = (e: ReactElement) =>
  typeof e.type === "string" ? e.type : nomComposant(e.type as Composant);
/** Les éléments posés dans le <Canvas>, par nom de composant. */
function elements() {
  return Children.toArray(canvas.contenu).filter(isValidElement) as ReactElement[];
}
const noms = () => elements().map(nomDe);
const trouver = (nom: string) => elements().find((e) => nomDe(e) === nom)!;

/** Quand le GPU fatigue, PerformanceMonitor appelle onDecline : la page baisse sa qualité. */
function gpuFatigue() {
  const moniteur = trouver("PerformanceMonitor").props as { onDecline: () => void };
  act(() => moniteur.onDecline());
}

const PROPS_SALLE = {
  nomSalle: "Espace",
  oeuvres: [],
  actif: 0,
  onActif: () => undefined,
  animationsReduites: false,
};
const PROPS_HUB = {
  lancer: null,
  designee: null,
  animationsReduites: false,
  onArret: () => undefined,
  onPorte: () => undefined,
  intro: null,
  ligne: 0,
  onIntro: () => undefined,
};

describe.each([
  ["la rotonde", () => <HubCanvas {...PROPS_HUB} />, "ChampDeVision", "EffectComposer"],
  ["une salle", () => <RoomScene salleId="espace" {...PROPS_SALLE} />, "Cadrage", "EffectComposer"],
  [
    "la salle zéro",
    () => <RoomScene salleId="zero" {...PROPS_SALLE} />,
    "Cadrage",
    "EffetsCorruption",
  ],
])("Canvas de %s", (_page, page, cadrage, effets) => {
  it("démarre en haute qualité, avec ses effets", () => {
    render(page());

    expect(canvas.dpr).toEqual([1, 1.6]);
    expect(noms()).toContain(effets);
    expect(noms()).toContain(cadrage);
  });

  it("baisse la résolution et coupe les effets quand le GPU fatigue", () => {
    render(page());

    gpuFatigue();

    expect(canvas.dpr).toBe(1);
    expect(noms()).not.toContain(effets);
  });

  it.each([
    ["un écran large", 1600, 600],
    ["un écran carré", 800, 800],
    ["un téléphone en hauteur", 390, 844],
  ])("cadre la caméra pour %s, dans des bornes raisonnables", async (_ecran, width, height) => {
    render(page());
    const camera = new PerspectiveCamera(60, width / height);

    const rendu = await ReactThreeTestRenderer.create(trouver(cadrage), {
      camera,
      size: { width, height, top: 0, left: 0 },
    } as never);

    expect(camera.fov).toBeGreaterThanOrEqual(48);
    expect(camera.fov).toBeLessThanOrEqual(80);
    expect(camera.fov).not.toBe(60);
    await rendu.unmount();
  });
});
