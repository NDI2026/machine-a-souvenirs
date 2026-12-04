import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer, PerformanceMonitor, useGLTF } from "@react-three/drei";
import { Bloom, EffectComposer, SMAA, ToneMapping, Vignette } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import {
  CanvasTexture,
  CatmullRomCurve3,
  MathUtils,
  PerspectiveCamera,
  SRGBColorSpace,
  Vector3,
  type Mesh,
  type MeshStandardMaterial,
  type Object3D,
  type SpotLight,
} from "three";
import type { OeuvrePublique } from "@mas/content";
import { fichierModele } from "@mas/content/utils";
import { ModelOrFallback } from "../components/ModelOrFallback";
import { Tableau } from "../components/Tableau";
import { indexActif } from "../logic/navigation";
import {
  ATLAS_ORDRE,
  ROMAINS,
  SOCLES_MAQUETTE,
  TABLEAUX,
  indexAtlas,
  poseSocle,
  poseSurRail,
  poseTableau,
  soclesUtilises,
  type Pose,
} from "../logic/salles";
import { ancrerSpots, lumiere, preparerMaquette, trouver } from "./gltf";
import { EcransArchives, EffetsCorruption, VERT_ZERO, etatCorruption } from "./SalleZero";

export const URL_SALLE = "/scenes/salle.glb";
useGLTF.preload(URL_SALLE);

/** Événement DOM pour piloter le rail depuis les boutons HTML (fiche, clavier). */
export const EVT_NAVIGUER = "mas:naviguer";
/** Durée de la marche dans le couloir (s). */
export const DUREE_COULOIR = 4.2;

interface Props {
  salleId: string;
  nomSalle: string;
  oeuvres: OeuvrePublique[];
  actif: number;
  onActif: (index: number) => void;
  animationsReduites: boolean;
}

/**
 * 🏛️ Gabarit UNIQUE de salle (maquette Blender « Salle ») : couloir voûté, galerie à niches,
 * 8 socles. Seuls changent le médaillon, le cartouche et les œuvres posées sur les socles.
 */
export function RoomScene(props: Props) {
  const [qualite, setQualite] = useState(true);
  const zero = props.salleId === "zero";
  return (
    <div className="canvas">
      <Canvas
        dpr={qualite ? [1, 1.6] : 1}
        camera={{ position: [0, 1.65, -0.4], fov: 62, near: 0.05, far: 200 }}
        gl={{ antialias: true }}
      >
        <PerformanceMonitor onDecline={() => setQualite(false)} />
        <color attach="background" args={["#0b0a08"]} />
        <Environment resolution={128} frames={1}>
          <Lightformer
            intensity={1.2}
            color="#ffe2b3"
            position={[0, 6, -22]}
            rotation-x={Math.PI / 2}
            scale={[2, 18, 1]}
          />
          <Lightformer intensity={0.4} color="#c8a04b" position={[0, 3, 0]} scale={[12, 3, 1]} />
        </Environment>
        <hemisphereLight args={zero ? [VERT_ZERO, "#020604", 0.35] : ["#f4efe6", "#0f3d2e", 0.5]} />
        <Galerie {...props} />
        <Cadrage />
        {qualite && zero && <EffetsCorruption animationsReduites={props.animationsReduites} />}
        {qualite && !zero && (
          <EffectComposer multisampling={4}>
            <Bloom luminanceThreshold={1} intensity={0.4} mipmapBlur />
            <Vignette eskil={false} offset={0.25} darkness={0.65} />
            <ToneMapping mode={ToneMappingMode.NEUTRAL} />
            <SMAA />
          </EffectComposer>
        )}
      </Canvas>
    </div>
  );
}

function Cadrage() {
  const { camera, size } = useThree();
  useEffect(() => {
    const cam = camera as PerspectiveCamera;
    const aspect = size.width / size.height;
    cam.fov = MathUtils.clamp((2 * Math.atan(0.85 / aspect) * 180) / Math.PI, 50, 80);
    cam.updateProjectionMatrix();
  }, [camera, size]);
  return null;
}

/** Couloir : de l'entrée jusqu'au seuil de la galerie (repère three.js). */
const CHEMIN_COULOIR = [
  new Vector3(0, 1.65, -0.4),
  new Vector3(0, 1.68, -6),
  new Vector3(0, 1.7, -11.2),
  new Vector3(0, 1.72, -13.6),
];

/** Contenu de la salle : maquette, couloir, rail des œuvres (exporté pour les tests de scène). */
export function Galerie({ salleId, nomSalle, oeuvres, actif, onActif, animationsReduites }: Props) {
  const { scene } = useGLTF(URL_SALLE);
  const camera = useThree((s) => s.camera);
  // salle zéro : les archives sont des écrans accrochés dans les niches, pas des objets sur socles
  const zero = salleId === "zero";
  const nb = zero ? TABLEAUX.length : soclesUtilises(oeuvres.length);
  const rail = useRail(nb);

  const maquette = useMemo(() => {
    preparerMaquette(scene);
    ancrerSpots(scene);
    scene.updateMatrixWorld(true);
    // socles inutilisés : rangés (la salle garde son architecture)
    const ancres: Vector3[] = [];
    const spots: SpotLight[] = [];
    for (let n = 1; n <= SOCLES_MAQUETTE; n++) {
      const socle = trouver(scene, `Socle_${n}`);
      const spot = lumiere<SpotLight>(scene, `Spot_Socle_${n}`);
      const utilise = !zero && n <= nb;
      if (socle) socle.visible = utilise;
      if (spot) {
        spot.visible = utilise;
        spot.userData.base ??= spot.intensity;
        spots.push(spot);
      }
      const ancre = trouver(scene, `Ancre_${n}`);
      ancres.push(
        ancre ? ancre.getWorldPosition(new Vector3()) : new Vector3(0, 1.06, -16 - 2 * n),
      );
    }
    habillerMedaillon(scene, salleId);
    return { ancres, spots };
  }, [scene, nb, salleId, zero]);

  const poses = useMemo<Pose[]>(
    () =>
      zero
        ? TABLEAUX.map((t) => poseTableau(t.cote, t.z))
        : maquette.ancres.slice(0, Math.max(nb, 1)).map((a) => poseSocle(a.x, a.z)),
    [maquette, nb, zero],
  );
  const couloir = useMemo(() => {
    const premiere = poses[0]!;
    return new CatmullRomCurve3([...CHEMIN_COULOIR, new Vector3(...premiere.position)]);
  }, [poses]);

  // temps de la scène : somme des pas d'image (déterministe, pilotable en test)
  const horloge = useRef(0);
  const dernierActif = useRef(-1);
  const regard = useMemo(() => new Vector3(), []);
  const tmp = useMemo(() => new Vector3(), []);

  useFrame((_, dt) => {
    const ecoule = (horloge.current += dt);
    const duree = animationsReduites ? 0.01 : DUREE_COULOIR;
    const u = Math.min(1, ecoule / duree);
    // la caméra glisse vers l'œuvre visée (instantané en mouvement réduit)
    const r = rail.current;
    r.courant += (r.cible - r.courant) * (animationsReduites ? 1 : 1 - Math.exp(-dt * 2.4));
    // salle zéro : la corruption suit le mouvement (couloir, puis d'une archive à l'autre)
    etatCorruption.mouvement =
      u < 1 ? 1 - u * 0.6 : Math.min(1, Math.abs(r.cible - r.courant) * 1.8);
    const progression = nb > 1 ? r.courant / (nb - 1) : 0;
    const pose = poseSurRail(poses, progression);

    if (u < 1) {
      // marche dans le couloir, puis on tourne la tête vers le premier socle
      const e = MathUtils.smootherstep(u, 0, 1);
      camera.position.copy(couloir.getPointAt(e));
      const fond = tmp.set(0, 2.1, -30);
      const vise = new Vector3(...pose.cible);
      regard.copy(fond).lerp(vise, MathUtils.smoothstep(u, 0.7, 1));
    } else {
      camera.position.set(...pose.position);
      regard.set(...pose.cible);
    }
    camera.lookAt(regard);

    const i = indexActif(progression, nb);
    if (i !== dernierActif.current) {
      dernierActif.current = i;
      onActif(i);
    }
    maquette.spots.forEach((s, n) => {
      const base = s.userData.base as number;
      const vise = n === i ? base * 1.5 : base * 0.7;
      s.intensity += (vise - s.intensity) * 0.08;
    });
  });

  return (
    <>
      <primitive object={scene} />
      <Cartouche texte={`SALLE ${ROMAINS[salleId] ?? ""} · ${nomSalle.toUpperCase()}`} />
      {zero && <EcransArchives archives={oeuvres} actif={actif} />}
      {!zero &&
        oeuvres.slice(0, nb).map((oeuvre, n) => {
          const a = maquette.ancres[n]!;
          return (
            <group key={oeuvre.id}>
              <group position={[a.x, a.y, a.z]}>
                <ModelOrFallback
                  fichier={fichierModele(oeuvre)}
                  artefact={oeuvre.artefact}
                  animationsReduites={animationsReduites}
                  taille={0.8}
                />
              </group>
              {oeuvre.image && <Tableau image={oeuvre.image} cote={a.x < 0 ? -1 : 1} z={a.z} />}
            </group>
          );
        })}
    </>
  );
}

/** Le médaillon du fond de salle affiche le logo de la salle (même atlas que la rotonde). */
function habillerMedaillon(scene: Object3D, salleId: string) {
  const logo = trouver<Mesh>(scene, "Galerie_Medaillon_Logo");
  const mesh =
    logo && ((logo as Mesh).isMesh ? (logo as Mesh) : (logo.children[0] as Mesh | undefined));
  if (!mesh) return;
  const mat = (mesh.material as MeshStandardMaterial).clone();
  if (mat.map) {
    mat.map = mat.map.clone();
    // la maquette est réglée sur la case « espace » de l'atlas
    mat.map.offset.x = (indexAtlas(salleId) - ATLAS_ORDRE.indexOf("espace")) / ATLAS_ORDRE.length;
    mat.map.needsUpdate = true;
    if (mat.emissiveMap) mat.emissiveMap = mat.map;
  }
  mesh.material = mat;
}

/** Plaque gravée « SALLE II · ESPACE » sur le cartouche noir du fond. */
function Cartouche({ texte }: { texte: string }) {
  const [texture, setTexture] = useState<CanvasTexture | null>(null);
  useEffect(() => {
    let actif = true;
    void document.fonts.load('600 64px "Bodoni Moda"').finally(() => {
      if (!actif) return;
      const c = document.createElement("canvas");
      c.width = 2048;
      c.height = 360;
      const g = c.getContext("2d")!;
      g.fillStyle = "#16130F";
      g.fillRect(0, 0, c.width, c.height);
      g.fillStyle = "#C8A04B";
      g.textAlign = "center";
      g.textBaseline = "middle";
      let taille = 150;
      do {
        g.font = `600 ${taille}px "Bodoni Moda", Didot, serif`;
        taille -= 6;
      } while (g.measureText(texte).width > c.width * 0.9 && taille > 40);
      g.fillText(texte, c.width / 2, c.height / 2 + 6);
      const t = new CanvasTexture(c);
      t.colorSpace = SRGBColorSpace;
      t.anisotropy = 8;
      setTexture(t);
    });
    return () => {
      actif = false;
    };
  }, [texte]);
  if (!texture) return null;
  return (
    <mesh position={[0, 1.35, -31.89]}>
      <planeGeometry args={[2.5, 0.44]} />
      <meshStandardMaterial
        map={texture}
        emissiveMap={texture}
        emissive="#ffffff"
        emissiveIntensity={0.35}
        roughness={0.4}
      />
    </mesh>
  );
}

/**
 * Rail des socles : molette, flèches du clavier, glissé tactile et boutons HTML (EVT_NAVIGUER)
 * font avancer d'une œuvre à la fois. La caméra suit en douceur dans useFrame.
 */
function useRail(nb: number) {
  const rail = useRef({ cible: 0, courant: 0 });
  useEffect(() => {
    const aller = (delta: number) => {
      rail.current.cible = MathUtils.clamp(
        Math.round(rail.current.cible) + delta,
        0,
        Math.max(nb - 1, 0),
      );
    };
    // Une fenêtre modale (questionnaire de sortie) est ouverte : la galerie derrière ne bouge pas.
    const modaleOuverte = () => document.querySelector('[aria-modal="true"]') !== null;
    let attente = 0;
    let cumul = 0;
    const molette = (e: WheelEvent) => {
      if (modaleOuverte()) return;
      if ((e.target as Element | null)?.closest?.(".cartel")) return; // le cartel défile seul
      cumul += e.deltaY + e.deltaX;
      const maintenant = performance.now();
      if (Math.abs(cumul) < 40 || maintenant < attente) return;
      aller(Math.sign(cumul));
      cumul = 0;
      attente = maintenant + 550;
    };
    const clavier = (e: KeyboardEvent) => {
      // les flèches servent aux champs de saisie : la caméra ne bouge pas
      if (modaleOuverte() || (e.target as Element | null)?.closest?.("input, textarea")) return;
      if (e.key === "ArrowDown" || e.key === "ArrowRight" || e.key === "PageDown") aller(1);
      if (e.key === "ArrowUp" || e.key === "ArrowLeft" || e.key === "PageUp") aller(-1);
    };
    const bouton = (e: Event) => aller((e as CustomEvent<number>).detail);
    let depart: { x: number; y: number } | null = null;
    const toucheDebut = (e: TouchEvent) => {
      const t = e.touches[0];
      depart = t ? { x: t.clientX, y: t.clientY } : null;
    };
    const toucheFin = (e: TouchEvent) => {
      const t = e.changedTouches[0];
      if (!depart || !t || modaleOuverte() || (e.target as Element | null)?.closest?.(".cartel"))
        return;
      const dx = depart.x - t.clientX;
      const dy = depart.y - t.clientY;
      const d = Math.abs(dx) > Math.abs(dy) ? dx : dy;
      if (Math.abs(d) > 40) aller(Math.sign(d));
      depart = null;
    };
    window.addEventListener("wheel", molette, { passive: true });
    window.addEventListener("keydown", clavier);
    window.addEventListener(EVT_NAVIGUER, bouton);
    window.addEventListener("touchstart", toucheDebut, { passive: true });
    window.addEventListener("touchend", toucheFin);
    return () => {
      window.removeEventListener("wheel", molette);
      window.removeEventListener("keydown", clavier);
      window.removeEventListener(EVT_NAVIGUER, bouton);
      window.removeEventListener("touchstart", toucheDebut);
      window.removeEventListener("touchend", toucheFin);
    };
  }, [nb]);
  return rail;
}
