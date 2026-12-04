import ReactThreeTestRenderer from "@react-three/test-renderer";
import { Group, Mesh, type BufferGeometry, type MeshStandardMaterial, type Object3D } from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ModelOrFallback } from "./ModelOrFallback";

// Le chargement glTF réel passe par le réseau : on fournit une maquette en mémoire.
const gltf = vi.hoisted(() => ({ scene: null as Object3D | null, urls: [] as string[] }));
vi.mock("@react-three/drei", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@react-three/drei")>()),
  useGLTF: (url: string) => {
    gltf.urls.push(url);
    return { scene: gltf.scene };
  },
}));

type Rendu = Awaited<ReturnType<typeof ReactThreeTestRenderer.create>>;

function simulerHead(reponse: Promise<Response>) {
  const fetchSimule = vi.fn(() => reponse);
  vi.stubGlobal("fetch", fetchSimule);
  return fetchSimule;
}

const reponseHead = (statut: number, type: string) =>
  Promise.resolve(new Response(null, { status: statut, headers: { "content-type": type } }));

/** Monte le composant, puis laisse la vérification HEAD aboutir. */
async function afficher(props: Parameters<typeof ModelOrFallback>[0]): Promise<Rendu> {
  const rendu = await ReactThreeTestRenderer.create(<ModelOrFallback {...props} />);
  await ReactThreeTestRenderer.act(() => Promise.resolve());
  return rendu;
}

const formeProvisoire = (rendu: Rendu) =>
  rendu.scene.findAll((n) => n.type === "Mesh" && n.props.position?.[1] === 0.42);

describe("ModelOrFallback", () => {
  let rendu: Rendu | undefined;

  beforeEach(() => {
    const maquette = new Group();
    maquette.name = "Maquette";
    maquette.add(new Mesh());
    gltf.scene = maquette;
    gltf.urls = [];
  });

  afterEach(async () => {
    await rendu?.unmount();
    rendu = undefined;
  });

  it("vérifie l'existence du modèle par une requête HEAD", async () => {
    const fetchSimule = simulerHead(reponseHead(404, "text/plain"));

    rendu = await afficher({ fichier: "jwst-2021.glb" });

    expect(fetchSimule).toHaveBeenCalledWith("/models/jwst-2021.glb", { method: "HEAD" });
  });

  it.each([
    ["le fichier est absent", () => reponseHead(404, "text/plain")],
    [
      "le serveur renvoie la page HTML de repli",
      () => reponseHead(200, "text/html; charset=utf-8"),
    ],
    ["le réseau échoue", () => Promise.reject(new Error("hors ligne"))],
  ])("affiche la forme provisoire quand %s", async (_cas, repondre) => {
    simulerHead(repondre());

    rendu = await afficher({ fichier: "absent.glb", couleur: "#123456" });

    const [forme] = formeProvisoire(rendu);
    expect(forme).toBeDefined();
    const materiau = (forme?.instance as Mesh<BufferGeometry, MeshStandardMaterial>).material;
    expect(materiau.color.getHexString()).toBe("123456");
    expect(gltf.urls).toEqual([]);
  });

  it("fait tourner la forme provisoire à chaque image", async () => {
    simulerHead(reponseHead(404, "text/plain"));
    rendu = await afficher({ fichier: "absent.glb" });
    const forme = formeProvisoire(rendu)[0]?.instance as Mesh;
    const avant = forme.rotation.y;

    await ReactThreeTestRenderer.act(async () => rendu?.advanceFrames(2, 0.5));

    expect(forme.rotation.y).toBeCloseTo(avant + 2 * 0.5 * 0.6);
  });

  it("charge le modèle 3D quand il existe, sur une copie de la maquette", async () => {
    simulerHead(reponseHead(200, "model/gltf-binary"));

    rendu = await afficher({ fichier: "jwst-2021.glb", taille: 2 });

    expect(gltf.urls).toContain("/models/jwst-2021.glb");
    const copie = rendu.scene.find((n) => n.instance.name === "Maquette").instance;
    expect(copie).not.toBe(gltf.scene);
    expect(rendu.scene.find((n) => n.type === "Group" && n.props.scale === 2)).toBeDefined();
    expect(formeProvisoire(rendu)).toHaveLength(0);
  });

  it("ignore une réponse arrivée après le démontage", async () => {
    let repondre: (r: Response) => void = () => undefined;
    simulerHead(new Promise<Response>((resolve) => (repondre = resolve)));
    rendu = await ReactThreeTestRenderer.create(<ModelOrFallback fichier="lent.glb" />);

    await rendu.unmount();
    rendu = undefined;
    repondre(new Response(null, { status: 200, headers: { "content-type": "model/gltf-binary" } }));
    await Promise.resolve();

    expect(gltf.urls).toEqual([]);
  });
});
