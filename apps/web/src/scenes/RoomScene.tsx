import { useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer, ScrollControls, useScroll } from "@react-three/drei";
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import { CatmullRomCurve3, Vector3 } from "three";
import type { Oeuvre } from "@mas/content";
import { fichierModele } from "@mas/content/utils";
import { ModelOrFallback } from "../components/ModelOrFallback";
import { indexActif } from "../logic/navigation";
import { THEME } from "../theme/theme";

/** Écart entre deux socles (mètres). */
const ECART = 5;
/** Événement DOM pour piloter le rail depuis les boutons HTML (fiche, clavier). */
export const EVT_NAVIGUER = "mas:naviguer";

interface Props {
  oeuvres: Oeuvre[];
  couleur: string;
  actif: number;
  onActif: (index: number) => void;
  animationsReduites: boolean;
}

/**
 * 🏺 Gabarit UNIQUE de salle, paramétré par la salle (couleur + œuvres).
 * La caméra suit un rail le long des socles quand on scrolle.
 */
export function RoomScene({ oeuvres, couleur, actif, onActif, animationsReduites }: Props) {
  return (
    <div className="canvas">
      <Canvas dpr={[1, 1.5]} camera={{ position: [0, 2.2, 6], fov: 50 }}>
        <color attach="background" args={[THEME.nuit]} />
        <fog attach="fog" args={[THEME.nuit, 8, 26]} />
        <ambientLight intensity={0.3} />
        <Environment resolution={128}>
          <Lightformer intensity={1.2} color={couleur} position={[0, 5, -5]} scale={[30, 4, 1]} />
        </Environment>

        <ScrollControls pages={Math.max(oeuvres.length, 1)} damping={animationsReduites ? 0 : 0.2}>
          <Rail nb={oeuvres.length} onActif={onActif} animationsReduites={animationsReduites} />
        </ScrollControls>

        <Decor longueur={(oeuvres.length - 1) * ECART} couleur={couleur} />

        {oeuvres.map((oeuvre, i) => (
          <Socle
            key={oeuvre.id}
            oeuvre={oeuvre}
            x={i * ECART}
            couleur={couleur}
            estActif={i === actif}
          />
        ))}

        <EffectComposer>
          <Bloom luminanceThreshold={0.9} intensity={THEME.bloom} mipmapBlur />
          <Vignette eskil={false} offset={0.2} darkness={0.7} />
        </EffectComposer>
      </Canvas>
    </div>
  );
}

function Rail({
  nb,
  onActif,
  animationsReduites,
}: {
  nb: number;
  onActif: (i: number) => void;
  animationsReduites: boolean;
}) {
  const scroll = useScroll();
  const camera = useThree((s) => s.camera);
  const dernierActif = useRef(-1);
  const regard = useMemo(() => new Vector3(), []);

  // Rail légèrement courbe qui passe devant chaque socle
  const courbe = useMemo(() => {
    const points = Array.from({ length: Math.max(nb, 2) }, (_, i) => {
      const x = Math.min(i, nb - 1) * ECART + (i >= nb ? 0.01 : 0);
      return new Vector3(x, 2.1, 5.2 + Math.sin(i * 1.3) * 0.6);
    });
    return new CatmullRomCurve3(points);
  }, [nb]);

  useFrame(() => {
    const t = scroll.offset;
    const point = courbe.getPointAt(Math.min(1, Math.max(0, t)));
    camera.position.copy(point);
    regard.set(point.x, 1.3, 0);
    camera.lookAt(regard);

    const i = indexActif(t, nb);
    if (i !== dernierActif.current) {
      dernierActif.current = i;
      onActif(i);
    }
  });

  // Flèches du clavier + boutons HTML → on fait défiler le conteneur de scroll
  useEffect(() => {
    const el = scroll.el;
    const aller = (delta: number) =>
      el.scrollTo({
        top: el.scrollTop + delta * el.clientHeight,
        behavior: animationsReduites ? "auto" : "smooth",
      });
    const clavier = (e: KeyboardEvent) => {
      if (e.key === "ArrowDown" || e.key === "ArrowRight") aller(1);
      if (e.key === "ArrowUp" || e.key === "ArrowLeft") aller(-1);
    };
    const bouton = (e: Event) => aller((e as CustomEvent<number>).detail);
    window.addEventListener("keydown", clavier);
    window.addEventListener(EVT_NAVIGUER, bouton);
    return () => {
      window.removeEventListener("keydown", clavier);
      window.removeEventListener(EVT_NAVIGUER, bouton);
    };
  }, [scroll, animationsReduites]);

  return null;
}

function Socle({
  oeuvre,
  x,
  couleur,
  estActif,
}: {
  oeuvre: Oeuvre;
  x: number;
  couleur: string;
  estActif: boolean;
}) {
  return (
    <group position={[x, 0, 0]}>
      <mesh position-y={0.5}>
        <cylinderGeometry args={[0.8, 0.95, 1, 32]} />
        <meshStandardMaterial color="#1b1f38" metalness={0.4} roughness={0.5} />
      </mesh>
      <mesh position-y={1.01} rotation-x={Math.PI / 2}>
        <torusGeometry args={[0.8, 0.03, 8, 64]} />
        <meshStandardMaterial
          color={couleur}
          emissive={couleur}
          emissiveIntensity={estActif ? 4 : 1.2}
          toneMapped={false}
        />
      </mesh>
      <group position-y={1.05}>
        <ModelOrFallback fichier={fichierModele(oeuvre)} couleur={couleur} />
      </group>
      <spotLight
        position={[0, 5, 2]}
        angle={0.45}
        penumbra={0.6}
        intensity={estActif ? 80 : 15}
        color={couleur}
      />
    </group>
  );
}

function Decor({ longueur, couleur }: { longueur: number; couleur: string }) {
  const largeur = longueur + 30;
  return (
    <group position-x={longueur / 2}>
      <mesh rotation-x={-Math.PI / 2}>
        <planeGeometry args={[largeur, 30]} />
        <meshStandardMaterial color="#0d1124" roughness={0.6} metalness={0.3} />
      </mesh>
      <mesh position={[0, 4, -4]}>
        <planeGeometry args={[largeur, 8]} />
        <meshStandardMaterial color={THEME.murs} roughness={1} />
      </mesh>
      <mesh position={[0, 6.5, -3.95]}>
        <boxGeometry args={[largeur, 0.06, 0.06]} />
        <meshStandardMaterial
          color={couleur}
          emissive={couleur}
          emissiveIntensity={2}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}
