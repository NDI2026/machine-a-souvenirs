import { describe, expect, it } from "vitest";
import {
  BoxGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PointLight,
  Raycaster,
  SpotLight,
  Texture,
  type Intersection,
} from "three";
import {
  ancrerSpots,
  lumiere,
  maillages,
  materiauxPropres,
  nomMateriau,
  preparerMaquette,
  trouver,
} from "./gltf";

function maillage(nomMateriau: string, nom = nomMateriau): Mesh<BoxGeometry, MeshStandardMaterial> {
  const m = new Mesh(new BoxGeometry(), new MeshStandardMaterial({ name: nomMateriau }));
  m.name = nom;
  return m;
}

function groupe(nom: string, ...enfants: Object3D[]): Group {
  const g = new Group();
  g.name = nom;
  if (enfants.length) g.add(...enfants);
  return g;
}

describe("trouver", () => {
  it("retrouve un objet par son nom Blender, ou null", () => {
    const porte = groupe("Porte_Espace");
    const racine = groupe("Racine", groupe("Murs", porte));

    expect(trouver(racine, "Porte_Espace")).toBe(porte);
    expect(trouver(racine, "Absente")).toBeNull();
  });
});

describe("lumiere", () => {
  it("renvoie l'objet s'il est lui-même une lumière", () => {
    const spot = new SpotLight();
    spot.name = "Spot";

    expect(lumiere(groupe("R", spot), "Spot")).toBe(spot);
  });

  it("cherche la première lumière parmi les descendants du nœud", () => {
    const premiere = new PointLight();
    const racine = groupe("R", groupe("Lustre", groupe("Bras"), premiere, new PointLight()));

    expect(lumiere(racine, "Lustre")).toBe(premiere);
  });

  it.each([
    ["un nœud absent", "Absent"],
    ["un nœud sans lumière", "Vide"],
  ])("renvoie null pour %s", (_cas, nom) => {
    expect(lumiere(groupe("R", groupe("Vide")), nom)).toBeNull();
  });
});

describe("maillages", () => {
  it("liste tous les maillages d'un objet multi-matériaux", () => {
    const a = maillage("A");
    const b = maillage("B");

    expect(maillages(groupe("R", a, groupe("G", b), new PointLight()))).toEqual([a, b]);
  });
});

describe("nomMateriau", () => {
  it.each([
    ["un matériau simple", new MeshStandardMaterial({ name: "Laiton" }), "Laiton"],
    [
      "un tableau de matériaux (le premier)",
      [new MeshStandardMaterial({ name: "Chene" }), new MeshStandardMaterial({ name: "X" })],
      "Chene",
    ],
    ["un tableau vide", [], ""],
  ])("lit le nom pour %s", (_cas, materiau, attendu) => {
    expect(nomMateriau(materiau)).toBe(attendu);
  });
});

describe("materiauxPropres", () => {
  it("clone uniquement les matériaux du préfixe demandé", () => {
    const lunette = maillage("Lunette_Porte");
    const mur = maillage("Marbre");
    const partage = lunette.material;
    const racine = groupe("R", lunette, mur);
    const murAvant = mur.material;

    const copies = materiauxPropres(racine, "Lunette");

    expect(copies).toHaveLength(1);
    expect(lunette.material).toBe(copies[0]);
    expect(lunette.material).not.toBe(partage);
    expect(lunette.material.name).toBe("Lunette_Porte");
    expect(mur.material).toBe(murAvant);
  });
});

describe("preparerMaquette", () => {
  function maquette() {
    const lampe = new PointLight("#fff", 683);
    const objets = {
      lampe,
      or: maillage("OrPatine"),
      marbre: maillage("Marbre"),
      pictos: maillage("Pictos_Atlas"),
      lunette: maillage("Lunette_Porte"),
      halo: maillage("Halo_Roue"),
      lustre: maillage("Lustre_Bougie"),
      cheveux: maillage("Fortuna_Cheveux"),
      cils: maillage("Fortuna_eyelashes04"),
      robe: maillage("Fortuna_Sequins"),
      verre: maillage("CdH_Verre"),
      ciel: maillage("Ciel_Nocturne"),
    };
    return { racine: groupe("R", ...Object.values(objets)), ...objets };
  }

  it("ramène l'intensité des lumières de l'échelle glTF à celle des maquettes", () => {
    const { racine, lampe } = maquette();

    preparerMaquette(racine);

    expect(lampe.intensity).toBeCloseTo(1);
  });

  it("règle les reflets selon le matériau", () => {
    const { racine, or, marbre } = maquette();

    preparerMaquette(racine);

    expect(or.material.envMapIntensity).toBe(0.85);
    expect(marbre.material.envMapIntensity).toBe(0.3);
  });

  it("détoure les logos sans transparence", () => {
    const { racine, pictos } = maquette();
    pictos.material.transparent = true;

    preparerMaquette(racine);

    expect(pictos.material).toMatchObject({ transparent: false, alphaTest: 0.4, depthWrite: true });
  });

  it.each(["lunette", "halo"] as const)("fait briller en or le matériau %s", (cle) => {
    const objets = maquette();

    preparerMaquette(objets.racine);

    expect(objets[cle].material.emissive.getHexString()).toBe("c8a04b");
    expect(objets[cle].material.toneMapped).toBe(false);
  });

  it("laisse briller le lustre sans le ternir", () => {
    const { racine, lustre, marbre } = maquette();

    preparerMaquette(racine);

    expect(lustre.material.toneMapped).toBe(false);
    expect(marbre.material.toneMapped).toBe(true);
  });

  it.each([
    ["cheveux", 0.2],
    ["cils", 0.3],
  ] as const)("détoure les %s de Fortuna, visibles des deux côtés", (cle, seuil) => {
    const objets = maquette();
    objets[cle].material.transparent = true;
    objets[cle].material.depthWrite = false;

    preparerMaquette(objets.racine);

    expect(objets[cle].material).toMatchObject({
      transparent: false,
      alphaTest: seuil,
      depthWrite: true,
      side: DoubleSide,
    });
  });

  it("modère les reflets de la robe de Fortuna", () => {
    const { racine, robe } = maquette();

    preparerMaquette(racine);

    expect(robe.material.envMapIntensity).toBe(0.9);
  });

  it("rend les verrières presque invisibles et transparentes aux clics", () => {
    const { racine, verre } = maquette();
    verre.material.opacity = 0.6;

    preparerMaquette(racine);

    expect(verre.material).toMatchObject({
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      envMapIntensity: 0.25,
      opacity: 0.1,
    });
    const touches: Intersection[] = [];
    verre.raycast(new Raycaster(), touches);
    expect(touches).toHaveLength(0);
  });

  it("peint le ciel nocturne sans éclairage, derrière tout le reste", () => {
    const { racine, ciel } = maquette();
    const etoiles = new Texture();
    ciel.material.emissiveMap = etoiles;

    preparerMaquette(racine);

    const peint = ciel.material as unknown as MeshBasicMaterial;
    expect(peint).toBeInstanceOf(MeshBasicMaterial);
    expect(peint).toMatchObject({ map: etoiles, toneMapped: false, fog: false, depthWrite: false });
    expect(ciel.renderOrder).toBe(-1);
    const touches: Intersection[] = [];
    ciel.raycast(new Raycaster(), touches);
    expect(touches).toHaveLength(0);
  });

  it("reprend la texture de base d'un ciel sans émission", () => {
    const { racine, ciel } = maquette();
    const peinture = new Texture();
    ciel.material.map = peinture;

    preparerMaquette(racine);

    expect((ciel.material as unknown as MeshBasicMaterial).map).toBe(peinture);
  });

  it("ne prépare la maquette qu'une seule fois", () => {
    const { racine, lampe } = maquette();

    preparerMaquette(racine);
    preparerMaquette(racine);

    expect(racine.userData.prepare).toBe(true);
    expect(lampe.intensity).toBeCloseTo(1);
  });
});

describe("ancrerSpots", () => {
  it("rattache au spot une cible orpheline", () => {
    const spot = new SpotLight();

    ancrerSpots(groupe("R", spot));

    expect(spot.target.parent).toBe(spot);
  });

  it("laisse en place une cible déjà dans la scène", () => {
    const spot = new SpotLight();
    const ailleurs = groupe("Ailleurs", spot.target);

    ancrerSpots(groupe("R", spot, ailleurs));

    expect(spot.target.parent).toBe(ailleurs);
  });
});
