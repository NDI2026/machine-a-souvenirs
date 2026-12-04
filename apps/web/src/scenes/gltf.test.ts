import { describe, expect, it } from "vitest";
import {
  BoxGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PointLight,
  SpotLight,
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
      oculus: maillage("Oculus"),
      verriere: maillage("Verriere"),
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

  it.each(["oculus", "verriere"] as const)("garde la lumière franche du matériau %s", (cle) => {
    const objets = maquette();

    preparerMaquette(objets.racine);

    expect(objets[cle].material.toneMapped).toBe(false);
    expect(objets.marbre.material.toneMapped).toBe(true);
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
