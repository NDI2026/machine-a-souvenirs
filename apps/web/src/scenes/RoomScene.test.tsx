import ReactThreeTestRenderer from "@react-three/test-renderer";
import { Group, Mesh, MeshStandardMaterial, Object3D, SpotLight, Texture } from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { OeuvrePublique } from "@mas/content";
import { SOCLES_MAQUETTE, TABLEAUX } from "../logic/salles";
import { uneOeuvre } from "../test/fixtures";
import { DUREE_COULOIR, EVT_NAVIGUER, Galerie } from "./RoomScene";
import { etatCorruption } from "./SalleZero";

const gltf = vi.hoisted(() => ({ scene: null as unknown }));
vi.mock("@react-three/drei", () => ({
  useGLTF: Object.assign(() => ({ scene: gltf.scene }), { preload: () => undefined }),
}));
// les œuvres et les écrans d'archives ont leurs propres tests : ici, seulement leur présence
vi.mock("../components/ModelOrFallback", () => ({
  ModelOrFallback: ({ fichier }: { fichier: string }) => <group name={`Modele:${fichier}`} />,
}));
vi.mock("../components/Tableau", () => ({
  Tableau: ({ image, cote }: { image: string; cote: number }) => (
    <group name={`Tableau:${image}:${cote}`} />
  ),
}));
vi.mock("./SalleZero", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./SalleZero")>()),
  EcransArchives: ({ actif }: { actif: number }) => <group name={`Ecrans:${actif}`} />,
}));

function nomme<T extends Object3D>(objet: T, nom: string): T {
  objet.name = nom;
  return objet;
}

/** Maquette minimale de la galerie : socles, ancres, spots et médaillon nommés comme dans Blender. */
function maquetteSalle() {
  const racine = new Group();
  for (let n = 1; n <= SOCLES_MAQUETTE; n++) {
    const ancre = nomme(new Object3D(), `Ancre_${n}`);
    ancre.position.set(n % 2 ? -1.2 : 1.2, 1.06, -16 - 2 * n);
    racine.add(
      nomme(new Mesh(), `Socle_${n}`),
      nomme(new SpotLight("#fff", 683), `Spot_Socle_${n}`),
      ancre,
    );
  }
  const logo = new MeshStandardMaterial({ name: "Logo", map: new Texture() });
  logo.emissiveMap = logo.map;
  racine.add(nomme(new Group(), "Galerie_Medaillon_Logo").add(new Mesh(undefined, logo)));
  return racine;
}

type Rendu = Awaited<ReturnType<typeof ReactThreeTestRenderer.create>>;

describe("Galerie", () => {
  let rendu: Rendu | undefined;
  let maquette: Group;
  const onActif = vi.fn();

  async function afficher(salleId: string, oeuvres: OeuvrePublique[], animationsReduites = false) {
    rendu = await ReactThreeTestRenderer.create(
      <Galerie
        salleId={salleId}
        nomSalle="Archives"
        oeuvres={oeuvres}
        actif={0}
        onActif={onActif}
        animationsReduites={animationsReduites}
      />,
    );
    return rendu;
  }
  const avancer = (secondes: number) => rendu!.advanceFrames(Math.round(secondes * 20), 0.05);
  const noms = () => rendu!.scene.findAll((n) => n.type === "Group").map((n) => n.instance.name);
  const naviguer = (delta: number) =>
    window.dispatchEvent(new CustomEvent(EVT_NAVIGUER, { detail: delta }));

  beforeEach(() => {
    maquette = maquetteSalle();
    gltf.scene = maquette;
    onActif.mockReset();
    // jsdom ne charge pas de polices et ne dessine pas : le cartouche reçoit un canvas inerte
    vi.stubGlobal(
      "document",
      Object.assign(document, { fonts: { load: () => Promise.resolve() } }),
    );
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      fillRect: vi.fn(),
      fillText: vi.fn(),
      measureText: () => ({ width: 100 }),
    } as unknown as CanvasRenderingContext2D);
  });

  afterEach(async () => {
    await rendu?.unmount();
    rendu = undefined;
    etatCorruption.mouvement = 1;
  });

  const oeuvres = [
    uneOeuvre({ id: "a", image: "a.png", artefact: "globe" }),
    uneOeuvre({ id: "b", titre: "B" }),
    uneOeuvre({ id: "c", titre: "C" }),
  ];

  it("pose une œuvre par socle utilisé et range les autres socles", async () => {
    await afficher("espace", oeuvres);

    expect(noms().filter((n) => n.startsWith("Modele:"))).toHaveLength(3);
    const visibles = Array.from(
      { length: SOCLES_MAQUETTE },
      (_, i) => maquette.getObjectByName(`Socle_${i + 1}`)!.visible,
    );
    expect(visibles.filter(Boolean).length).toBeGreaterThanOrEqual(3);
    expect(visibles.at(-1)).toBe(false);
  });

  it("accroche le tableau de l'œuvre dans la niche, du côté de son socle", async () => {
    await afficher("espace", oeuvres);

    // le premier socle de la maquette de test est à gauche
    expect(noms()).toContain("Tableau:a.png:-1");
    expect(noms().filter((n) => n.startsWith("Tableau:"))).toHaveLength(1);
  });

  it("utilise les huit socles de la maquette quand la salle est pleine", async () => {
    const huit = Array.from({ length: 9 }, (_, i) => uneOeuvre({ id: `o-${i}` }));
    await afficher("numerique", huit);

    expect(noms().filter((n) => n.startsWith("Modele:"))).toHaveLength(SOCLES_MAQUETTE);
  });

  it("parcourt le couloir, puis présente la première œuvre", async () => {
    await afficher("espace", oeuvres);

    await avancer(DUREE_COULOIR + 0.5);

    expect(onActif).toHaveBeenCalledWith(0);
  });

  it("avance d'une œuvre au clavier, à la molette et avec les boutons", async () => {
    await afficher("espace", oeuvres, true);
    await avancer(0.2);

    window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight" }));
    await avancer(0.2);
    expect(onActif).toHaveBeenLastCalledWith(1);

    window.dispatchEvent(new WheelEvent("wheel", { deltaY: 120 }));
    await avancer(0.2);
    expect(onActif).toHaveBeenLastCalledWith(2);

    naviguer(-1);
    await avancer(0.2);
    expect(onActif).toHaveBeenLastCalledWith(1);

    window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp" }));
    await avancer(0.2);
    expect(onActif).toHaveBeenLastCalledWith(0);
  });

  it("laisse les flèches aux champs de saisie : la caméra ne bouge pas", async () => {
    await afficher("espace", oeuvres, true);
    await avancer(0.2);
    const champ = document.body.appendChild(document.createElement("input"));

    champ.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    await avancer(0.2);

    champ.remove();
    expect(onActif).not.toHaveBeenCalledWith(1);
  });

  it("ne bouge pas derrière une fenêtre modale (clavier, molette, doigt)", async () => {
    await afficher("espace", oeuvres, true);
    await avancer(0.2);
    const fond = document.body.appendChild(document.createElement("div"));
    fond.appendChild(document.createElement("section")).setAttribute("aria-modal", "true");

    window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown" }));
    window.dispatchEvent(new WheelEvent("wheel", { deltaY: 120 }));
    window.dispatchEvent(
      new TouchEvent("touchstart", { touches: [{ clientX: 0, clientY: 300 } as Touch] }),
    );
    window.dispatchEvent(
      new TouchEvent("touchend", { changedTouches: [{ clientX: 0, clientY: 100 } as Touch] }),
    );
    await avancer(0.2);
    expect(onActif).not.toHaveBeenCalledWith(1);

    fond.remove();
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown" }));
    await avancer(0.2);
    expect(onActif).toHaveBeenLastCalledWith(1);
  });

  it("suit le glissé du doigt, et reste dans les bornes du rail", async () => {
    await afficher("espace", oeuvres, true);
    await avancer(0.2);
    const glisser = (y0: number, y1: number) => {
      window.dispatchEvent(
        new TouchEvent("touchstart", { touches: [{ clientX: 0, clientY: y0 } as Touch] }),
      );
      window.dispatchEvent(
        new TouchEvent("touchend", { changedTouches: [{ clientX: 0, clientY: y1 } as Touch] }),
      );
    };

    glisser(300, 100);
    await avancer(0.2);
    expect(onActif).toHaveBeenLastCalledWith(1);

    naviguer(10);
    await avancer(0.2);
    expect(onActif).toHaveBeenLastCalledWith(2);
  });

  it("affiche le logo de la salle sur le médaillon", async () => {
    await afficher("planete", oeuvres);
    const logo = maquette.getObjectByName("Galerie_Medaillon_Logo")!.children[0] as Mesh;

    const mat = logo.material as MeshStandardMaterial;
    expect(mat.map!.offset.x).not.toBe(0);
    expect(mat.emissiveMap).toBe(mat.map);
  });

  describe("salle zéro", () => {
    it("accroche les archives aux murs : aucun socle, aucun objet", async () => {
      await afficher("zero", oeuvres);

      expect(noms().filter((n) => n.startsWith("Modele:"))).toHaveLength(0);
      expect(noms()).toContain("Ecrans:0");
      for (let n = 1; n <= SOCLES_MAQUETTE; n++) {
        expect(maquette.getObjectByName(`Socle_${n}`)!.visible).toBe(false);
      }
    });

    it("corrompt la salle pendant la marche, puis la calme devant une archive", async () => {
      await afficher("zero", oeuvres);

      await avancer(0.5);
      expect(etatCorruption.mouvement).toBeGreaterThan(0.8);

      await avancer(DUREE_COULOIR + 4);
      expect(etatCorruption.mouvement).toBeLessThan(0.05);
    });

    it("compte six archives sur le rail", async () => {
      await afficher("zero", oeuvres, true);
      await avancer(0.2);

      naviguer(TABLEAUX.length + 3);
      await avancer(0.2);

      expect(onActif).toHaveBeenLastCalledWith(TABLEAUX.length - 1);
    });
  });
});
