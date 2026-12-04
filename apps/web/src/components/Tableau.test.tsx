import ReactThreeTestRenderer from "@react-three/test-renderer";
import { Texture, TextureLoader, type Group, type Mesh, type MeshStandardMaterial } from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { X_TABLEAU, Y_TABLEAU } from "../logic/salles";
import { Tableau, formatToile } from "./Tableau";

type Rendu = Awaited<ReturnType<typeof ReactThreeTestRenderer.create>>;

const reponseHead = (statut: number, type: string) =>
  Promise.resolve(new Response(null, { status: statut, headers: { "content-type": type } }));

/** Le chargeur d'images réel passe par le DOM : on rend une texture de 1600 × 900. */
function simulerChargeur() {
  const textures: Texture[] = [];
  const urls: string[] = [];
  vi.spyOn(TextureLoader.prototype, "load").mockImplementation((url, surCharge) => {
    const t = new Texture({ width: 1600, height: 900 } as unknown as HTMLImageElement);
    vi.spyOn(t, "dispose");
    textures.push(t);
    urls.push(url);
    surCharge?.(t);
    return t;
  });
  return { textures, urls };
}

describe("formatToile", () => {
  it("garde les proportions d'une image en paysage, bornée par la largeur", () => {
    const [l, h] = formatToile(1600, 900);
    expect(l).toBeCloseTo(1.4);
    expect(l / h).toBeCloseTo(16 / 9);
  });

  it("borne une image en portrait par la hauteur", () => {
    const [l, h] = formatToile(600, 900);
    expect(h).toBeCloseTo(1.1);
    expect(l / h).toBeCloseTo(2 / 3);
  });

  it("prend un format 4/3 si les dimensions sont inconnues", () => {
    const [l, h] = formatToile(0, 0);
    expect(l / h).toBeCloseTo(4 / 3);
  });
});

describe("Tableau", () => {
  let rendu: Rendu | undefined;
  let chargeur: ReturnType<typeof simulerChargeur>;

  beforeEach(() => {
    chargeur = simulerChargeur();
  });

  afterEach(async () => {
    await rendu?.unmount();
    rendu = undefined;
    vi.restoreAllMocks();
  });

  async function afficher(head: Promise<Response>, cote: -1 | 1 = -1) {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => head),
    );
    rendu = await ReactThreeTestRenderer.create(
      <Tableau image="trou-noir-2019.png" cote={cote} z={-20} />,
    );
    await ReactThreeTestRenderer.act(() => Promise.resolve());
    return rendu;
  }
  const cadre = () =>
    rendu!.scene.findAll((n) => n.instance.name === "Tableau:trou-noir-2019.png")[0]?.instance as
      Group | undefined;

  it("accroche l'image dans la niche, face au couloir, dans un cadre doré", async () => {
    await afficher(reponseHead(200, "image/png"));

    expect(chargeur.urls).toEqual(["/oeuvres/trou-noir-2019.png"]);
    const g = cadre()!;
    expect(g.position.toArray()).toEqual([-X_TABLEAU, Y_TABLEAU, -20]);
    expect(g.rotation.y).toBeCloseTo(Math.PI / 2);
    const toile = (g.children.at(-1) as Mesh).material as MeshStandardMaterial;
    expect(toile.map).toBe(chargeur.textures[0]);
  });

  it("accroche aussi une image servie sans type, au format 4/3 si ses dimensions sont inconnues", async () => {
    vi.mocked(TextureLoader.prototype.load).mockImplementation((url, surCharge) => {
      const t = new Texture<HTMLImageElement>();
      chargeur.textures.push(t);
      chargeur.urls.push(url);
      surCharge?.(t);
      return t;
    });

    await afficher(Promise.resolve(new Response(null, { status: 200 })));

    const toile = cadre()!.children.at(-1) as Mesh;
    toile.geometry.computeBoundingBox();
    const taille = toile.geometry.boundingBox!.max.clone().sub(toile.geometry.boundingBox!.min);
    expect(taille.x / taille.y).toBeCloseTo(4 / 3);
  });

  it("se tourne vers le couloir sur le mur de droite", async () => {
    await afficher(reponseHead(200, "image/png"), 1);

    expect(cadre()!.rotation.y).toBeCloseTo(-Math.PI / 2);
  });

  it.each([
    ["l'image n'est pas déposée", reponseHead(404, "text/plain")],
    ["le serveur renvoie la page de repli", reponseHead(200, "text/html")],
  ])("n'affiche rien quand %s", async (_cas, head) => {
    await afficher(head);

    expect(cadre()).toBeUndefined();
    expect(chargeur.urls).toEqual([]);
  });

  it("libère l'image quand la salle se démonte", async () => {
    await afficher(reponseHead(200, "image/png"));

    await rendu!.unmount();
    rendu = undefined;

    expect(chargeur.textures[0]!.dispose).toHaveBeenCalled();
  });

  it("libère aussitôt une image arrivée après le démontage", async () => {
    let charger: (t: Texture) => void = () => undefined;
    vi.mocked(TextureLoader.prototype.load).mockImplementation((_url, surCharge) => {
      charger = (t) => surCharge?.(t as Texture<HTMLImageElement>);
      return new Texture();
    });
    await afficher(reponseHead(200, "image/png"));
    await rendu!.unmount();
    rendu = undefined;

    const tardive = new Texture();
    const liberer = vi.spyOn(tardive, "dispose");
    charger(tardive);

    expect(liberer).toHaveBeenCalled();
  });
});
