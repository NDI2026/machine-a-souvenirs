import { Suspense, useMemo } from "react";
import { Center, Float, Resize, useGLTF } from "@react-three/drei";
import type { Artefact } from "@mas/content";
import { useFichierDisponible } from "./hooks";
import { Statuette } from "./Statuette";

/** Les statuettes sont dessinées à 60 cm : on les agrandit à la mesure du socle. */
export const ECHELLE_STATUETTE = 1.7;

interface Props {
  /** Nom du fichier dans public/models (ex. "trou-noir-2019.glb") */
  fichier: string;
  /** Statuette à montrer tant qu'il n'y a pas de modèle Blender */
  artefact?: Artefact;
  animationsReduites?: boolean;
  /** Hauteur visée de l'objet, en mètres */
  taille?: number;
}

/**
 * Affiche le modèle 3D d'une œuvre s'il existe dans public/models, sinon la statuette de
 * l'événement : la salle est complète avant que les modèles Blender soient prêts.
 */
export function ModelOrFallback({ fichier, artefact, animationsReduites, taille = 1.4 }: Props) {
  const url = `/models/${fichier}`;
  const disponible = useFichierDisponible(url);
  // la statuette repose sur le marbre du socle ; seul un modèle Blender flotte au-dessus
  const statuette = (
    <Statuette
      type={artefact}
      animationsReduites={animationsReduites}
      echelle={ECHELLE_STATUETTE}
    />
  );
  if (!disponible) return statuette;

  return (
    <Suspense fallback={statuette}>
      <Float speed={1.2} rotationIntensity={0.15} floatIntensity={0.25} floatingRange={[0, 0.08]}>
        <Modele url={url} taille={taille} />
      </Float>
    </Suspense>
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
