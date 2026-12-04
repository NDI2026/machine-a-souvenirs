import { useEffect, useState } from "react";
import { SRGBColorSpace, TextureLoader, type Texture } from "three";
import { X_TABLEAU, Y_TABLEAU } from "../logic/salles";
import { useFichierDisponible } from "./hooks";

/** Plus grande toile qui tient dans une niche en arche (2,2 m de large), cadre compris. */
const LARGEUR_MAX = 1.4;
const HAUTEUR_MAX = 1.1;
const CADRE = 0.07;
const OR = { color: "#C8A04B", metalness: 1, roughness: 0.3 };

/** Dimensions de la toile : on garde les proportions de l'image dans le cadre maximal. */
export function formatToile(largeur: number, hauteur: number): [number, number] {
  const ratio = largeur > 0 && hauteur > 0 ? largeur / hauteur : 4 / 3;
  return ratio >= LARGEUR_MAX / HAUTEUR_MAX
    ? [LARGEUR_MAX, LARGEUR_MAX / ratio]
    : [HAUTEUR_MAX * ratio, HAUTEUR_MAX];
}

/** Charge l'image une fois qu'on sait qu'elle existe ; la libère au démontage. */
function useToile(url: string, disponible: boolean): Texture | null {
  const [texture, setTexture] = useState<Texture | null>(null);
  useEffect(() => {
    if (!disponible) return;
    let actif = true;
    let chargee: Texture | null = null;
    new TextureLoader().load(url, (t) => {
      chargee = t;
      t.colorSpace = SRGBColorSpace;
      t.anisotropy = 8;
      if (actif) setTexture(t);
      else t.dispose();
    });
    return () => {
      actif = false;
      chargee?.dispose();
    };
  }, [url, disponible]);
  return texture;
}

interface Props {
  /** Fichier dans public/oeuvres/ (champ « chemin de l'image » du contenu) */
  image: string;
  /** Mur de la niche : −1 à gauche, 1 à droite */
  cote: -1 | 1;
  z: number;
}

/**
 * Tableau de l'événement, accroché dans la niche derrière son socle, dans un cadre doré.
 * Rien n'est affiché tant que l'image n'est pas déposée dans public/oeuvres/.
 */
export function Tableau({ image, cote, z }: Props) {
  const url = `/oeuvres/${image}`;
  const texture = useToile(url, useFichierDisponible(url));
  if (!texture) return null;

  const source = texture.image as { width?: number; height?: number } | undefined;
  const [l, h] = formatToile(source?.width ?? 0, source?.height ?? 0);
  return (
    <group
      name={`Tableau:${image}`}
      position={[cote * X_TABLEAU, Y_TABLEAU, z]}
      rotation={[0, cote < 0 ? Math.PI / 2 : -Math.PI / 2, 0]}
    >
      <mesh position={[0, 0, -0.03]}>
        <boxGeometry args={[l + 2 * CADRE, h + 2 * CADRE, 0.05]} />
        <meshStandardMaterial {...OR} />
      </mesh>
      <mesh position={[0, 0, -0.001]}>
        <boxGeometry args={[l + 0.02, h + 0.02, 0.01]} />
        <meshStandardMaterial color="#16130F" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0, 0.006]}>
        <planeGeometry args={[l, h]} />
        <meshStandardMaterial
          map={texture}
          emissiveMap={texture}
          emissive="#ffffff"
          emissiveIntensity={0.35}
          roughness={0.7}
        />
      </mesh>
    </group>
  );
}
