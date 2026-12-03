import {
  Color,
  Light,
  Mesh,
  MeshStandardMaterial,
  SpotLight,
  type Material,
  type Object3D,
} from "three";

/** Trouve un objet de la maquette par son nom Blender (les espaces/points deviennent « _ »). */
export function trouver<T extends Object3D = Object3D>(racine: Object3D, nom: string): T | null {
  return (racine.getObjectByName(nom) as T | undefined) ?? null;
}

export function lumiere<T extends Light = Light>(racine: Object3D, nom: string): T | null {
  const noeud = trouver(racine, nom);
  if (!noeud) return null;
  if ((noeud as Light).isLight) return noeud as T;
  let trouvee: T | null = null;
  noeud.traverse((o) => {
    if (!trouvee && (o as Light).isLight) trouvee = o as T;
  });
  return trouvee;
}

/** Tous les maillages d'un objet (un objet Blender multi-matériaux = plusieurs maillages). */
export function maillages(racine: Object3D): Mesh[] {
  const liste: Mesh[] = [];
  racine.traverse((o) => {
    if ((o as Mesh).isMesh) liste.push(o as Mesh);
  });
  return liste;
}

export const nomMateriau = (m: Material | Material[]) => (Array.isArray(m) ? m[0]?.name : m.name) ?? "";

/**
 * Donne à un objet sa propre copie des matériaux dont le nom commence par `prefixe`
 * (ex. la lunette d'une porte) pour pouvoir l'allumer seule.
 */
export function materiauxPropres(racine: Object3D, prefixe: string): MeshStandardMaterial[] {
  const copies: MeshStandardMaterial[] = [];
  for (const m of maillages(racine)) {
    if (!nomMateriau(m.material).startsWith(prefixe)) continue;
    const copie = (m.material as MeshStandardMaterial).clone();
    m.material = copie;
    copies.push(copie);
  }
  return copies;
}

/**
 * L'export glTF de Blender convertit les watts en candelas (×683 lm/W), alors que les rendus
 * Blender s'éclairent « en watts » : on revient à l'échelle des maquettes.
 */
const WATTS_VERS_THREE = 1 / 683;

/** Réglages communs (une seule fois par maquette) : lumières, laiton, verre, logos. */
export function preparerMaquette(racine: Object3D) {
  if (racine.userData.prepare) return;
  racine.userData.prepare = true;
  racine.traverse((o) => {
    const l = o as Light;
    if (l.isLight) l.intensity *= WATTS_VERS_THREE;
  });
  racine.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    const mat = m.material as MeshStandardMaterial;
    const nom = mat.name;
    if (nom.includes("OrPatine")) {
      mat.envMapIntensity = 1.3;
      mat.roughness = 0.3;
    }
    if (nom.includes("NoirLaque") || nom.includes("Sol_Marbre")) mat.envMapIntensity = 0.6;
    if (nom.includes("Pictos")) {
      // logos détourés : on coupe net plutôt que de mélanger (pas de problème de tri)
      mat.transparent = false;
      mat.alphaTest = 0.4;
      mat.depthWrite = true;
    }
    if (nom.includes("Lunette") || nom.includes("Halo")) {
      mat.emissive = new Color("#C8A04B");
      mat.toneMapped = false;
    }
    if (nom.includes("Oculus") || nom.includes("Verriere")) mat.toneMapped = false;
  });
}

/** Les spots exportés n'ont pas de cible dans la scène : on l'ajoute pour qu'ils visent juste. */
export function ancrerSpots(racine: Object3D) {
  racine.traverse((o) => {
    const s = o as SpotLight;
    if (s.isSpotLight && s.target && !s.target.parent) s.add(s.target);
  });
}
