import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Center, Float, Resize, useGLTF } from "@react-three/drei";
import type { Mesh } from "three";

interface Props {
  /** Nom du fichier dans public/models (ex. "jwst-2021.glb") */
  fichier: string;
  couleur: string;
  /** Hauteur visée de l'objet, en mètres */
  taille?: number;
}

/**
 * Affiche le modèle 3D d'une œuvre s'il existe dans public/models,
 * sinon une forme colorée : la salle fonctionne avant que les modèles Blender soient prêts.
 */
export function ModelOrFallback({ fichier, couleur, taille = 1.4 }: Props) {
  const url = `/models/${fichier}`;
  const disponible = useModeleDisponible(url);
  const forme = <FormeProvisoire couleur={couleur} />;

  return (
    <Float speed={1.5} rotationIntensity={0.3} floatIntensity={0.4}>
      {disponible ? (
        <Suspense fallback={forme}>
          <Modele url={url} taille={taille} />
        </Suspense>
      ) : (
        forme
      )}
    </Float>
  );
}

function Modele({ url, taille }: { url: string; taille: number }) {
  const { scene } = useGLTF(url);
  const copie = useMemo(() => scene.clone(true), [scene]);
  return (
    <Center top>
      <group scale={taille}>
        <Resize>
          <primitive object={copie} />
        </Resize>
      </group>
    </Center>
  );
}

function FormeProvisoire({ couleur }: { couleur: string }) {
  const ref = useRef<Mesh>(null);
  useFrame((_, dt) => {
    if (ref.current) ref.current.rotation.y += dt * 0.6;
  });
  return (
    <mesh ref={ref} position={[0, 0.7, 0]} castShadow>
      <icosahedronGeometry args={[0.55, 0]} />
      <meshStandardMaterial
        color={couleur}
        emissive={couleur}
        emissiveIntensity={0.6}
        flatShading
        metalness={0.3}
        roughness={0.4}
      />
    </mesh>
  );
}

/** Vérifie (HEAD) que le fichier .glb existe vraiment avant de le charger. */
function useModeleDisponible(url: string): boolean {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    let actif = true;
    fetch(url, { method: "HEAD" })
      .then((res) => {
        const type = res.headers.get("content-type") ?? "";
        if (actif) setOk(res.ok && !type.includes("text/html"));
      })
      .catch(() => actif && setOk(false));
    return () => {
      actif = false;
    };
  }, [url]);
  return ok;
}
