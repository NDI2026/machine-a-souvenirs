import { useImperativeHandle, type Ref } from "react";
import ReactThreeTestRenderer from "@react-three/test-renderer";
import { Group, Mesh, MeshStandardMaterial, Object3D, PointLight, SpotLight, Vector3 } from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ARRIVEE, DUREE_SORTIE, type EtapeIntro } from "../logic/intro";
import { ANGLES_PORTES } from "../logic/salles";
import { Rotonde, type Lancer } from "./Hub";

/** Commandes de caméra simulées : on vérifie seulement quand la scène les prend ou les rend. */
const controles = vi.hoisted(() => ({
  actuelles: null as null | {
    enabled: boolean;
    target: unknown;
    update: () => void;
  },
}));
const gltf = vi.hoisted(() => ({ scene: null as unknown }));

vi.mock("@react-three/drei", () => ({
  useGLTF: Object.assign(() => ({ scene: gltf.scene }), { preload: () => undefined }),
  OrbitControls: ({ ref }: { ref: Ref<unknown> }) => {
    useImperativeHandle(ref, () => controles.actuelles);
    return null;
  },
  Sparkles: () => <group name="Paillettes" />,
}));

type Rendu = Awaited<ReturnType<typeof ReactThreeTestRenderer.create>>;

function nomme<T extends Object3D>(objet: T, nom: string): T {
  objet.name = nom;
  return objet;
}

const maillage = (nom: string, materiau: string) =>
  nomme(new Mesh(undefined, new MeshStandardMaterial({ name: materiau })), nom);

/** Maquette minimale de la rotonde : mêmes noms d'objets que l'export Blender. */
function maquetteHub() {
  const racine = new Group();
  racine.add(nomme(new Object3D(), "Roulette_Rotor"), nomme(new Object3D(), "Roulette_Bille"));
  racine.add(nomme(new SpotLight("#fff", 100), "Spot_Roulette"));
  for (const salle of Object.keys(ANGLES_PORTES)) {
    racine.add(
      nomme(new Group(), `Porte_${salle}`).add(maillage(`Lunette_${salle}`, "CdH_Lunette")),
      maillage(`Porte_${salle}_halo`, "CdH_Halo"),
      nomme(new PointLight("#fff", 683), `Applique_${salle}`),
      nomme(new SpotLight("#fff", 683), `Signal_${salle}`),
    );
  }
  // Fortuna : racine, colonne → cou → tête, et bras droit, face à l'entrée (+Z)
  const croupiere = nomme(new Group(), "Croupiere");
  croupiere.position.set(0, 0, 5);
  const buste = nomme(new Object3D(), "Fortuna_spine_03");
  buste.position.set(0, 1.3, 0);
  const cou = nomme(new Object3D(), "Fortuna_neck_01");
  cou.position.set(0, 0.2, 0);
  const tete = nomme(new Object3D(), "Fortuna_head");
  tete.position.set(0, 0.12, 0);
  const bras = nomme(new Object3D(), "Fortuna_upperarm_r");
  bras.position.set(-0.2, 0.1, 0);
  const avantBras = nomme(new Object3D(), "Fortuna_lowerarm_r");
  avantBras.position.set(-0.3, 0, 0);
  cou.add(tete);
  bras.add(avantBras);
  buste.add(cou, bras);
  const corps = maillage("Fortuna_Corps", "Fortuna_Peau");
  croupiere.add(buste, corps);
  racine.add(croupiere);
  return { racine, croupiere, tete, bras, corps };
}

interface PropsTest {
  intro?: EtapeIntro | null;
  ligne?: number;
  lancer?: Lancer | null;
  designee?: string | null;
  animationsReduites?: boolean;
}

describe("Rotonde", () => {
  let rendu: Rendu | undefined;
  let maquette: ReturnType<typeof maquetteHub>;
  const onIntro = vi.fn();
  const onArret = vi.fn();
  const onPorte = vi.fn();

  const element = (p: PropsTest) => (
    <Rotonde
      lancer={p.lancer ?? null}
      designee={p.designee ?? null}
      animationsReduites={p.animationsReduites ?? false}
      onArret={onArret}
      onPorte={onPorte}
      intro={p.intro === undefined ? null : p.intro}
      ligne={p.ligne ?? 0}
      onIntro={onIntro}
    />
  );

  async function afficher(p: PropsTest = {}) {
    rendu = await ReactThreeTestRenderer.create(element(p));
    return rendu;
  }

  /** Avance la scène de `secondes`, par images de 1/20 s. */
  const avancer = (secondes: number) => rendu!.advanceFrames(Math.round(secondes * 20), 0.05);
  /** La maquette telle que montée dans la scène (elle reçoit les clics). */
  const maquetteMontee = () => rendu!.scene.findAll((n) => n.instance === maquette.racine)[0]!;

  beforeEach(() => {
    maquette = maquetteHub();
    gltf.scene = maquette.racine;
    controles.actuelles = { enabled: true, target: new Vector3(), update: vi.fn() };
    onIntro.mockReset();
    onArret.mockReset();
    onPorte.mockReset();
  });

  afterEach(async () => {
    await rendu?.unmount();
    rendu = undefined;
  });

  describe("hors de l'intro", () => {
    it("cache Fortuna et laisse la caméra au visiteur", async () => {
      await afficher();
      await avancer(0.5);

      expect(maquette.croupiere.visible).toBe(false);
      expect(controles.actuelles!.enabled).toBe(true);
    });

    it("fait tourner la roue lentement au repos", async () => {
      await afficher();
      const rotor = maquette.racine.getObjectByName("Roulette_Rotor")!;

      await avancer(2);

      expect(rotor.rotation.y).toBeCloseTo(0.24, 1);
    });
  });

  describe("intro", () => {
    it("fait voler la caméra jusqu'à Fortuna, puis le signale une seule fois", async () => {
      await afficher({ intro: "arrivee" });
      await avancer(1);
      expect(controles.actuelles!.enabled).toBe(false);
      expect(maquette.croupiere.visible).toBe(true);
      expect(onIntro).not.toHaveBeenCalled();

      await avancer(ARRIVEE.duree);
      expect(onIntro).toHaveBeenCalledExactlyOnceWith("arrivee");
    });

    it("cadre Fortuna pendant l'accueil : elle regarde le visiteur et le salue", async () => {
      await afficher({ intro: "arrivee" });
      await avancer(ARRIVEE.duree + 0.1);
      const teteAuRepos = maquette.tete.quaternion.clone();
      const brasAuRepos = maquette.bras.quaternion.clone();

      await rendu!.update(element({ intro: "accueil", ligne: 0 }));
      await avancer(0.8);

      expect(maquette.tete.quaternion.angleTo(teteAuRepos)).toBeGreaterThan(0.01);
      expect(maquette.bras.quaternion.angleTo(brasAuRepos)).toBeGreaterThan(0.05);
      // le salut est fini : le bras revient près du repos
      await avancer(2);
      expect(maquette.bras.quaternion.angleTo(brasAuRepos)).toBeLessThan(0.1);
    });

    it("hoche la tête à chaque nouvelle réplique", async () => {
      await afficher({ intro: "accueil", ligne: 0 });
      await avancer(3);
      const avant = maquette.tete.quaternion.clone();

      await rendu!.update(element({ intro: "accueil", ligne: 1 }));
      await avancer(0.35);

      expect(maquette.tete.quaternion.angleTo(avant)).toBeGreaterThan(0.005);
    });

    it("efface Fortuna dans des paillettes, puis rend la caméra au visiteur", async () => {
      await afficher({ intro: "accueil" });
      await avancer(1);

      await rendu!.update(element({ intro: "sortie" }));
      await avancer(0.1);
      const peau = maquette.corps.material as MeshStandardMaterial;
      expect(peau.transparent).toBe(true);
      expect(rendu!.scene.findAll((n) => n.instance.name === "Paillettes")).toHaveLength(1);

      await avancer(1.2);
      expect(peau.opacity).toBeGreaterThan(0);
      expect(peau.opacity).toBeLessThan(1);

      await avancer(DUREE_SORTIE);
      expect(maquette.croupiere.visible).toBe(false);
      expect(onIntro).toHaveBeenCalledExactlyOnceWith("sortie");

      await rendu!.update(element({ intro: null }));
      await avancer(0.1);
      expect(controles.actuelles!.enabled).toBe(true);
      expect(controles.actuelles!.update).toHaveBeenCalled();
      expect(rendu!.scene.findAll((n) => n.instance.name === "Paillettes")).toHaveLength(0);
    });

    it("sans animation : le vol est instantané et sans paillettes", async () => {
      await afficher({ intro: "arrivee", animationsReduites: true });
      await avancer(0.05);
      expect(onIntro).toHaveBeenCalledExactlyOnceWith("arrivee");

      await rendu!.update(element({ intro: "sortie", animationsReduites: true }));
      await avancer(0.05);
      expect(rendu!.scene.findAll((n) => n.instance.name === "Paillettes")).toHaveLength(0);
    });

    it("ignore les portes tant que l'intro se joue", async () => {
      await afficher({ intro: "accueil" });
      const porte = maquette.racine.getObjectByName("Lunette_espace")!;

      await rendu!.fireEvent(maquetteMontee(), "click", {
        object: porte,
        stopPropagation: () => undefined,
      });

      expect(onPorte).not.toHaveBeenCalled();
    });
  });

  describe("roulette et portes", () => {
    it("lance la bille et signale son arrêt sur la case tirée", async () => {
      await afficher();
      await avancer(0.1);
      const lancer = { index: 3, id: 1, alea: 0.5 };

      await rendu!.update(element({ lancer }));
      await avancer(1);
      expect(controles.actuelles!.enabled).toBe(false);
      await avancer(20);

      expect(onArret).toHaveBeenCalledExactlyOnceWith(lancer);
    });

    it("éclaire la porte désignée", async () => {
      await afficher({ designee: "espace" });
      const lunette = maquette.racine.getObjectByName("Lunette_espace") as Mesh;
      const autre = maquette.racine.getObjectByName("Lunette_planete") as Mesh;

      await avancer(3);

      expect((lunette.material as MeshStandardMaterial).emissiveIntensity).toBeGreaterThan(5);
      expect((autre.material as MeshStandardMaterial).emissiveIntensity).toBeLessThan(1);
    });

    it("montre une main au survol d'une porte, et la retire en la quittant", async () => {
      await afficher();
      const porte = maquette.racine.getObjectByName("Lunette_espace")!;
      const survoler = (object: Object3D) =>
        rendu!.fireEvent(maquetteMontee(), "pointerMove", { object });

      await survoler(porte);
      expect(document.body.style.cursor).toBe("pointer");
      await survoler(porte); // même porte : rien ne change
      expect(document.body.style.cursor).toBe("pointer");

      await survoler(maquette.corps);
      expect(document.body.style.cursor).toBe("auto");

      await survoler(porte);
      await rendu!.fireEvent(maquetteMontee(), "pointerOut", {});
      expect(document.body.style.cursor).toBe("auto");
    });

    it("ignore un clic ailleurs que sur une porte", async () => {
      await afficher();

      await rendu!.fireEvent(maquetteMontee(), "click", {
        object: maquette.corps,
        stopPropagation: () => undefined,
      });

      expect(onPorte).not.toHaveBeenCalled();
    });

    it("pousse la porte cliquée, depuis la porte ou son médaillon", async () => {
      await afficher();
      const porte = maquette.racine.getObjectByName("Lunette_espace")!;

      await rendu!.fireEvent(maquetteMontee(), "click", {
        object: porte,
        stopPropagation: () => undefined,
      });

      expect(onPorte).toHaveBeenCalledExactlyOnceWith("espace");
    });
  });
});
