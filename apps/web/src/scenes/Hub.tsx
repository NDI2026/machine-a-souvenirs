import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import {
  Environment,
  Lightformer,
  OrbitControls,
  PerformanceMonitor,
  useGLTF,
} from "@react-three/drei";
import { Bloom, EffectComposer, ToneMapping, Vignette } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import { MathUtils, PerspectiveCamera, Vector3, type MeshStandardMaterial, type Object3D, type PointLight, type SpotLight } from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { PAS, etatBille, lisser, planifierLancer, type PlanLancer } from "@mas/core/roulette";
import { curseur } from "../components/hooks";
import { ANGLES_PORTES, poseVersPorte, type Pose } from "../logic/salles";
import { ancrerSpots, lumiere, materiauxPropres, preparerMaquette, trouver } from "./gltf";

export const URL_HUB = "/scenes/hub.glb";
useGLTF.preload(URL_HUB);

/** Géométrie de la roue (mètres, repère three.js), relevée sur la maquette Blender. */
const PISTE = { rayon: 2.55, hauteur: 0.03 };
const CASE = { rayon: 1.7, hauteur: -0.13 };
const HAUTEUR_REBOND = 0.1;
const ROTATION_REPOS = 0.12; // rad/s quand personne ne joue

const POSE_ENTREE: Pose = { position: [0, 1.7, 9.2], cible: [0, 1.55, 0] };
const POSE_PLONGEE: Pose = { position: [0, 6.4, 6.6], cible: [0, 0, -0.6] };

export interface Lancer {
  /** Case tirée par le serveur */
  index: number;
  /** Identifiant du lancer (relance l'animation même si la case est la même) */
  id: number;
  /** Variation des vitesses, sans effet sur le résultat */
  alea: number;
}

interface Props {
  lancer: Lancer | null;
  /** Salle à éclairer (bille arrêtée, ou porte choisie à la main) */
  designee: string | null;
  animationsReduites: boolean;
  onArret: (lancer: Lancer) => void;
  onPorte: (salle: string) => void;
  children?: ReactNode;
}

export function HubCanvas(props: Props) {
  const [qualite, setQualite] = useState(true);
  return (
    <div className="canvas">
      <Canvas
        dpr={qualite ? [1, 1.6] : 1}
        camera={{ position: POSE_ENTREE.position, fov: 60, near: 0.1, far: 80 }}
        gl={{ antialias: true }}
      >
        <PerformanceMonitor onDecline={() => setQualite(false)} />
        <color attach="background" args={["#0b0a08"]} />
        <Environment resolution={256} frames={1}>
          <Lightformer form="ring" intensity={1.6} color="#ffe2b3" position={[0, 11, 0]} rotation-x={Math.PI / 2} scale={5} />
          <Lightformer intensity={0.5} color="#f4efe6" position={[0, 4, -10]} scale={[16, 4, 1]} />
          <Lightformer intensity={0.35} color="#c8a04b" position={[0, 4, 10]} rotation-y={Math.PI} scale={[16, 4, 1]} />
        </Environment>
        <Rotonde {...props} />
        <ChampDeVision />
        {qualite && (
          <EffectComposer multisampling={4}>
            <Bloom luminanceThreshold={1} intensity={0.55} mipmapBlur />
            <Vignette eskil={false} offset={0.25} darkness={0.6} />
            <ToneMapping mode={ToneMappingMode.NEUTRAL} />
          </EffectComposer>
        )}
      </Canvas>
    </div>
  );
}

/** Même cadrage que la caméra Blender (90° horizontal) quel que soit l'écran. */
function ChampDeVision() {
  const { camera, size } = useThree();
  useEffect(() => {
    const cam = camera as PerspectiveCamera;
    const aspect = size.width / size.height;
    const vertical = (2 * Math.atan(Math.tan(Math.PI / 4) / aspect) * 180) / Math.PI;
    cam.fov = MathUtils.clamp(vertical, 48, 78);
    cam.updateProjectionMatrix();
  }, [camera, size]);
  return null;
}

interface Porte {
  salle: string;
  lunettes: MeshStandardMaterial[];
  halos: MeshStandardMaterial[];
  applique: PointLight | null;
  signal: SpotLight | null;
  intensiteApplique: number;
}

interface Rotonde {
  rotor: Object3D;
  bille: Object3D;
  portes: Porte[];
}

function preparerRotonde(scene: Object3D): Rotonde {
  preparerMaquette(scene);
  ancrerSpots(scene);
  // Les 8 lumières des pilastres coûtent cher pour peu d'effet : l'environnement les remplace.
  scene.traverse((o) => {
    if (o.name.startsWith("Pilastre_") && (o as PointLight).isLight) o.visible = false;
  });
  const spotRoue = lumiere<SpotLight>(scene, "Spot_Roulette");
  const intensiteSignal = (spotRoue?.intensity ?? 100) * 1.6;
  const portes: Porte[] = Object.keys(ANGLES_PORTES).map((salle) => {
    const noeud = trouver(scene, `Porte_${salle}`)!;
    const halo = trouver(scene, `Porte_${salle}_halo`);
    const applique = lumiere<PointLight>(scene, `Applique_${salle}`);
    const signal = lumiere<SpotLight>(scene, `Signal_${salle}`);
    if (signal) {
      signal.userData.max = intensiteSignal;
      signal.intensity = 0;
      signal.angle = 0.42;
      signal.penumbra = 0.6;
    }
    const lunettes = materiauxPropres(noeud, "CdH_Lunette");
    const halos = halo ? materiauxPropres(halo, "CdH_Halo") : [];
    for (const m of [...lunettes, ...halos]) m.emissiveIntensity = 0;
    return { salle, lunettes, halos, applique, signal, intensiteApplique: applique?.intensity ?? 0 };
  });
  return {
    rotor: trouver(scene, "Roulette_Rotor")!,
    bille: trouver(scene, "Roulette_Bille")!,
    portes,
  };
}

function Rotonde({ lancer, designee, animationsReduites, onArret, onPorte }: Props) {
  const { scene } = useGLTF(URL_HUB);
  const camera = useThree((s) => s.camera);
  const controles = useRef<OrbitControlsImpl>(null);
  const [survol, setSurvol] = useState<string | null>(null);

  // préparée une seule fois par maquette (useMemo peut s'exécuter deux fois en StrictMode)
  const maquette = useMemo(() => (scene.userData.hub ??= preparerRotonde(scene)) as Rotonde, [scene]);

  // --- état de la roue (refs : mis à jour à chaque image, sans re-rendu React)
  const roue = useRef({ rotation: 0, angleBille: 0, caseBille: 0 });
  const plan = useRef<{ lancer: Lancer; plan: PlanLancer; debut: number } | null>(null);
  const termine = useRef<number | null>(null);
  const poseCible = useRef<Pose | null>(null);
  const regard = useMemo(() => new Vector3(...POSE_ENTREE.cible), []);
  const tmp = useMemo(() => new Vector3(), []);

  useEffect(() => {
    if (!lancer || animationsReduites) return;
    poseCible.current = POSE_PLONGEE;
  }, [lancer, animationsReduites]);

  useEffect(() => {
    poseCible.current = designee ? poseVersPorte(designee) : poseCible.current;
  }, [designee]);

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime;
    const r = roue.current;

    // 1. Nouveau lancer : on planifie depuis la position actuelle
    if (lancer && plan.current?.lancer.id !== lancer.id && termine.current !== lancer.id) {
      plan.current = {
        lancer,
        plan: planifierLancer(lancer.index, r.rotation, r.angleBille, lancer.alea),
        debut: t,
      };
    }

    // 2. Roue et bille
    let descente = 1;
    let rebond = 0;
    const p = plan.current;
    if (p) {
      const ecoule = t - p.debut;
      const e = etatBille(p.plan, ecoule);
      r.rotation = e.rotationRoue;
      r.angleBille = e.angleBille;
      descente = e.descente;
      rebond = e.rebond;
      if (ecoule < p.plan.temps.lancer) {
        // le croupier reprend la bille dans sa case et la lance sur la piste
        const u = ecoule / p.plan.temps.lancer;
        descente = 1 - lisser(u);
        rebond = Math.sin(Math.PI * u) * 2.2;
      }
      if (e.phase === "repos" && termine.current !== p.lancer.id) {
        termine.current = p.lancer.id;
        r.caseBille = p.lancer.index;
        plan.current = null;
        onArret(p.lancer);
      }
    } else {
      r.rotation += dt * (designee ? ROTATION_REPOS * 0.5 : ROTATION_REPOS);
      r.angleBille = r.caseBille * PAS - r.rotation;
    }
    maquette.rotor.rotation.y = r.rotation;
    const rayon = PISTE.rayon + (CASE.rayon - PISTE.rayon) * descente;
    const hauteur =
      PISTE.hauteur + (CASE.hauteur - PISTE.hauteur) * descente ** 3 + rebond * HAUTEUR_REBOND;
    maquette.bille.position.set(
      rayon * Math.sin(r.angleBille),
      hauteur,
      -rayon * Math.cos(r.angleBille),
    );

    // 3. Lumière tamisée : seule la porte désignée s'allume
    const enJeu = !!plan.current;
    const k = 1 - Math.exp(-dt * 3);
    for (const porte of maquette.portes) {
      const estDesignee = porte.salle === designee;
      const estSurvolee = porte.salle === survol;
      const lunette = estDesignee ? 7 : estSurvolee ? 1.4 : enJeu ? 0.05 : 0.15;
      for (const m of porte.lunettes) m.emissiveIntensity += (lunette - m.emissiveIntensity) * k;
      for (const m of porte.halos) m.emissiveIntensity += ((estDesignee ? 3.5 : 0) - m.emissiveIntensity) * k;
      if (porte.applique) {
        const facteur = estDesignee ? 3.5 : designee ? 0.35 : enJeu ? 0.6 : 1;
        const vise = porte.intensiteApplique * facteur;
        porte.applique.intensity += (vise - porte.applique.intensity) * k;
      }
      if (porte.signal) {
        const vise = estDesignee ? (porte.signal.userData.max as number) : 0;
        porte.signal.intensity += (vise - porte.signal.intensity) * k;
      }
    }

    // 4. Caméra : libre (OrbitControls) tant qu'aucune pose n'est imposée
    const pose = poseCible.current;
    const ctl = controles.current;
    if (pose) {
      if (ctl) ctl.enabled = false;
      const kc = 1 - Math.exp(-dt * (animationsReduites ? 30 : 1.6));
      camera.position.lerp(tmp.set(...pose.position), kc);
      regard.lerp(tmp.set(...pose.cible), kc);
      camera.lookAt(regard);
    }
  });

  /** Remonte jusqu'à la porte (ou son médaillon) touchée par le pointeur. */
  const porteTouchee = (o: Object3D | null): string | null => {
    for (let n = o; n; n = n.parent) {
      const m = /^(?:Porte|Medaillon)_([a-z]+)/.exec(n.name);
      if (m && m[1] && m[1] in ANGLES_PORTES) return m[1];
    }
    return null;
  };

  return (
    <>
      {/* l'oculus de la coupole (lumière de surface Blender, non exportable en glTF) */}
      <pointLight position={[0, 10.6, 0]} intensity={70} color="#ffe0b3" />
      <hemisphereLight args={["#f4efe6", "#0f3d2e", 0.12]} />
      <primitive
        object={scene}
        onClick={(e: ThreeEvent<MouseEvent>) => {
          const salle = porteTouchee(e.object);
          if (!salle) return;
          e.stopPropagation();
          onPorte(salle);
        }}
        onPointerMove={(e: ThreeEvent<PointerEvent>) => {
          const salle = porteTouchee(e.object);
          if (salle !== survol) {
            setSurvol(salle);
            curseur(!!salle);
          }
        }}
        onPointerOut={() => {
          setSurvol(null);
          curseur(false);
        }}
      />
      <OrbitControls
        ref={controles}
        target={POSE_ENTREE.cible}
        enablePan={false}
        enableZoom={false}
        enableDamping
        rotateSpeed={0.35}
        minPolarAngle={1.2}
        maxPolarAngle={1.62}
      />
    </>
  );
}
