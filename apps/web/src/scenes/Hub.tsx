import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import {
  Environment,
  Lightformer,
  OrbitControls,
  PerformanceMonitor,
  Sparkles,
  useGLTF,
} from "@react-three/drei";
import { Bloom, EffectComposer, SMAA, ToneMapping, Vignette } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import {
  CatmullRomCurve3,
  MathUtils,
  PerspectiveCamera,
  Quaternion,
  Vector3,
  type Material,
  type SkinnedMesh,
  type MeshStandardMaterial,
  type Object3D,
  type PointLight,
  type SpotLight,
} from "three";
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

/** Intro : vol d'arrivée de la caméra, accueil par Fortuna, puis elle s'efface. */
export type EtapeIntro = "arrivee" | "accueil" | "sortie";

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
const courbe = (points: Vector3[]) => new CatmullRomCurve3(points, false, "centripetal");
/** Du ciel étoilé de la coupole, la caméra plonge en tournant autour de la roue jusqu'à Fortuna. */
const ARRIVEE = {
  duree: 8,
  positions: courbe([
    v(2.2, 7.6, 2.6),
    v(6.4, 5.6, 1.2),
    v(7.2, 3.6, 6.2),
    v(3.2, 2.3, 9.4),
    v(-0.75, 1.62, 6.95),
  ]),
  cibles: courbe([v(0, 17, -3), v(0, 7, 0), v(0, 0.6, 0), v(0, 1.2, 3.5), v(-0.25, 1.2, 5)]),
};
const SORTIE = 3.2;
/** Cadrage de l'accueil : buste et visage de Fortuna au-dessus de la boîte de dialogue. */
const CADRAGE = v(-0.25, 1.2, 5);
const lisse = (u: number) => u * u * u * (u * (u * 6 - 15) + 10);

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
  /** Étape de l'intro en cours (null : rotonde libre, Fortuna absente) */
  intro: EtapeIntro | null;
  /** Réplique de Fortuna (elle ponctue chaque nouvelle réplique) */
  ligne: number;
  /** Fin d'une étape animée de l'intro (vol d'arrivée, sortie) */
  onIntro: (fin: EtapeIntro) => void;
  children?: ReactNode;
}

export function HubCanvas(props: Props) {
  const [qualite, setQualite] = useState(true);
  return (
    <div className="canvas">
      <Canvas
        dpr={qualite ? [1, 1.6] : 1}
        camera={{ position: POSE_ENTREE.position, fov: 60, near: 0.1, far: 200 }}
        gl={{ antialias: true }}
      >
        <PerformanceMonitor onDecline={() => setQualite(false)} />
        <color attach="background" args={["#0b0a08"]} />
        <Environment resolution={256} frames={1}>
          <Lightformer
            form="ring"
            intensity={1.6}
            color="#ffe2b3"
            position={[0, 11, 0]}
            rotation-x={Math.PI / 2}
            scale={5}
          />
          <Lightformer intensity={0.5} color="#f4efe6" position={[0, 4, -10]} scale={[16, 4, 1]} />
          <Lightformer
            intensity={0.35}
            color="#c8a04b"
            position={[0, 4, 10]}
            rotation-y={Math.PI}
            scale={[16, 4, 1]}
          />
        </Environment>
        <Rotonde {...props} />
        <ChampDeVision />
        {qualite && (
          <EffectComposer multisampling={4}>
            <Bloom luminanceThreshold={1} intensity={0.4} mipmapBlur />
            <Vignette eskil={false} offset={0.25} darkness={0.6} />
            <ToneMapping mode={ToneMappingMode.NEUTRAL} />
            <SMAA />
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

/** Fortuna, l'hôtesse de l'intro : squelette exporté de Blender (os « Fortuna_* »), posé au repos. */
interface Fortuna {
  racine: Object3D;
  tete: Object3D;
  cou: Object3D;
  buste: Object3D;
  brasD: Object3D;
  /** Rotation de repos de chaque os animé */
  repos: Map<Object3D, Quaternion>;
  /** Axe (monde) qui lève le bras droit vers le haut */
  leverBras: Vector3;
  /** Axe (monde) gauche → droite de Fortuna, pour hocher la tête */
  cote: Vector3;
  /** Matériaux de Fortuna (fondus quand elle s'efface) */
  materiaux: Material[];
  /** Milieu du corps (repère du monde), d'où partent les paillettes */
  centre: Vector3;
}

interface Rotonde {
  rotor: Object3D;
  bille: Object3D;
  portes: Porte[];
  fortuna: Fortuna | null;
}

function preparerFortuna(scene: Object3D): Fortuna | null {
  const racine = trouver(scene, "Croupiere");
  const os = ["head", "neck_01", "spine_03", "upperarm_r", "lowerarm_r"].map((n) =>
    trouver(scene, `Fortuna_${n}`),
  );
  const [tete, cou, buste, brasD, avantBrasD] = os;
  if (!racine || !tete || !cou || !buste || !brasD || !avantBrasD) return null;
  const materiaux = new Set<Material>();
  racine.traverse((o) => {
    // squelette animé : la boîte englobante d'origine ne suit pas la pose
    if ((o as SkinnedMesh).isSkinnedMesh) o.frustumCulled = false;
    const m = (o as SkinnedMesh).material;
    if (m) for (const x of Array.isArray(m) ? m : [m]) materiaux.add(x);
  });
  scene.updateMatrixWorld(true);
  const haut = new Vector3(0, 1, 0);
  const directionBras = avantBrasD
    .getWorldPosition(new Vector3())
    .sub(brasD.getWorldPosition(new Vector3()))
    .normalize();
  return {
    racine,
    tete,
    cou,
    buste,
    brasD,
    repos: new Map([tete, cou, buste, brasD].map((o) => [o, o.quaternion.clone()])),
    leverBras: directionBras.clone().cross(haut).normalize(),
    cote: new Vector3(1, 0, 0).applyQuaternion(racine.getWorldQuaternion(new Quaternion())),
    materiaux: [...materiaux],
    centre: buste.getWorldPosition(new Vector3()),
  };
}

const qTmp = new Quaternion();
const qParent = new Quaternion();
const qMonde = new Quaternion();
const HAUT = new Vector3(0, 1, 0);

/**
 * Tourne un os de son repos par une rotation exprimée dans le repère du monde
 * (indépendant des axes propres aux os exportés).
 */
function tournerOs(os: Object3D, repos: Quaternion, rotationMonde: Quaternion, k: number) {
  os.parent!.getWorldQuaternion(qParent);
  qTmp.copy(qParent).invert().multiply(rotationMonde).multiply(qParent).multiply(repos);
  os.quaternion.slerp(qTmp, k);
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
    return {
      salle,
      lunettes,
      halos,
      applique,
      signal,
      intensiteApplique: applique?.intensity ?? 0,
    };
  });
  return {
    rotor: trouver(scene, "Roulette_Rotor")!,
    bille: trouver(scene, "Roulette_Bille")!,
    portes,
    fortuna: preparerFortuna(scene),
  };
}

function Rotonde({
  lancer,
  designee,
  animationsReduites,
  onArret,
  onPorte,
  intro,
  ligne,
  onIntro,
}: Props) {
  const { scene } = useGLTF(URL_HUB);
  const camera = useThree((s) => s.camera);
  const controles = useRef<OrbitControlsImpl>(null);
  const [survol, setSurvol] = useState<string | null>(null);

  // préparée une seule fois par maquette (useMemo peut s'exécuter deux fois en StrictMode)
  const maquette = useMemo(
    () => (scene.userData.hub ??= preparerRotonde(scene)) as Rotonde,
    [scene],
  );

  // --- état de la roue (refs : mis à jour à chaque image, sans re-rendu React)
  const roue = useRef({ rotation: 0, angleBille: 0, caseBille: 0 });
  const plan = useRef<{ lancer: Lancer; plan: PlanLancer; debut: number } | null>(null);
  const termine = useRef<number | null>(null);
  const poseCible = useRef<Pose | null>(null);
  const regard = useMemo(() => new Vector3(...POSE_ENTREE.cible), []);
  const tmp = useMemo(() => new Vector3(), []);
  const viseFortuna = useMemo(() => new Vector3(), []);
  // étape d'intro en cours, depuis quand, et trajet de sortie (calculé au départ de la caméra)
  const etape = useRef<{ nom: EtapeIntro | null; debut: number; trajet?: typeof ARRIVEE }>({
    nom: null,
    debut: 0,
  });
  const parole = useRef({ ligne: -1, debut: 0 });
  const libre = useRef(intro === null);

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
      for (const m of porte.halos)
        m.emissiveIntensity += ((estDesignee ? 3.5 : 0) - m.emissiveIntensity) * k;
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

    // 4. Intro : la caméra suit son trajet ; Fortuna n'est là que pendant l'intro
    if (etape.current.nom !== intro) {
      etape.current = { nom: intro, debut: t };
      parole.current.ligne = -1; // le salut part quand l'accueil commence
      if (intro === "sortie") {
        // elle s'efface pendant que la caméra recule jusqu'à l'entrée de la rotonde
        etape.current.trajet = {
          duree: SORTIE,
          positions: courbe([
            camera.position.clone(),
            v(-2.6, 2.6, 9.6),
            v(...POSE_ENTREE.position),
          ]),
          cibles: courbe([regard.clone(), v(0, 1.5, 2.5), v(...POSE_ENTREE.cible)]),
        };
        for (const m of maquette.fortuna?.materiaux ?? []) m.transparent = true;
      }
    }
    const dansIntro = t - etape.current.debut;
    const ctl0 = controles.current;
    if (intro) {
      if (ctl0) ctl0.enabled = false;
      const trajet = intro === "sortie" ? etape.current.trajet! : ARRIVEE;
      if (intro === "accueil") {
        // plan rapproché qui respire, et avance doucement vers elle
        const avance = Math.min(dansIntro / 16, 1) * 0.35;
        camera.position
          .copy(ARRIVEE.positions.getPoint(1))
          .lerp(CADRAGE, avance / ARRIVEE.positions.getPoint(1).distanceTo(CADRAGE));
        if (!animationsReduites) {
          camera.position.x += Math.sin(t * 0.4) * 0.05;
          camera.position.y += Math.sin(t * 0.55) * 0.025;
        }
        regard.copy(CADRAGE);
      } else {
        const u = animationsReduites ? 1 : Math.min(dansIntro / trajet.duree, 1);
        const k = lisse(u);
        camera.position.copy(trajet.positions.getPoint(k));
        regard.copy(trajet.cibles.getPoint(k));
        if (u >= 1 && etape.current.debut >= 0) {
          etape.current.debut = -Infinity; // signalé une seule fois
          onIntro(intro);
        }
      }
      camera.lookAt(regard);
    } else if (!libre.current) {
      // fin (ou intro passée) : retour à l'entrée et caméra rendue au visiteur
      libre.current = true;
      camera.position.set(...POSE_ENTREE.position);
      regard.set(...POSE_ENTREE.cible);
      camera.lookAt(regard);
      if (ctl0) {
        ctl0.target.copy(regard);
        ctl0.enabled = true;
        ctl0.update();
      }
    }

    // 5. Fortuna accueille le visiteur des yeux et du geste, puis présente la roue et s'efface
    const f = maquette.fortuna;
    if (f) f.racine.visible = !!intro && !(intro === "sortie" && dansIntro > SORTIE * 0.6);
    if (f && f.racine.visible) {
      if (parole.current.ligne !== ligne) parole.current = { ligne, debut: t };
      const sortie = intro === "sortie" ? dansIntro : -1;
      const fondu = sortie < 0 ? 1 : 1 - MathUtils.smoothstep(sortie, 0.9, SORTIE * 0.6);
      for (const m of f.materiaux) m.opacity = fondu;
      // elle ne quitte pas le visiteur des yeux
      const cible = viseFortuna.copy(camera.position);
      // direction du regard dans le repère de Fortuna (elle regarde vers +Z local)
      f.racine.worldToLocal(cible).sub(f.racine.worldToLocal(f.tete.getWorldPosition(tmp)));
      const lacet = MathUtils.clamp(Math.atan2(cible.x, cible.z), -1.1, 1.1);
      const tangage = MathUtils.clamp(
        Math.atan2(cible.y, Math.hypot(cible.x, cible.z)),
        -0.5,
        0.35,
      );
      const kf = animationsReduites ? 1 : 1 - Math.exp(-dt * 3.2);
      // petit hochement de tête à chaque réplique
      const depuisParole = t - parole.current.debut;
      const hoche =
        intro === "accueil" && !animationsReduites && depuisParole < 0.7
          ? Math.sin((Math.PI * depuisParole) / 0.7) * 0.07
          : 0;
      // le cou prend 40 % du mouvement, la tête le reste
      for (const [os, part] of [
        [f.cou, 0.4],
        [f.tete, 0.6],
      ] as const) {
        qMonde
          .setFromAxisAngle(HAUT, lacet * part)
          .multiply(qTmp.setFromAxisAngle(f.cote, (tangage - hoche) * part));
        tournerOs(os, f.repos.get(os)!, qMonde, kf);
      }
      // respiration, et bras droit : salut à l'arrivée, puis elle présente la roue en partant
      const respire = animationsReduites ? 0 : Math.sin(t * 1.1);
      tournerOs(
        f.buste,
        f.repos.get(f.buste)!,
        qMonde.setFromAxisAngle(f.cote, respire * 0.012),
        1,
      );
      const depuis = intro === "accueil" && ligne === 0 ? depuisParole : Infinity;
      const geste = depuis < 1.6 && !animationsReduites ? Math.sin((Math.PI * depuis) / 1.6) : 0;
      const presente = sortie >= 0 ? 1 : 0;
      qMonde
        .setFromAxisAngle(HAUT, presente * lacet * 0.55)
        .multiply(
          qTmp.setFromAxisAngle(f.leverBras, 0.55 * geste + 0.35 * presente + respire * 0.01),
        );
      tournerOs(f.brasD, f.repos.get(f.brasD)!, qMonde, kf);
    }

    // 6. Caméra : libre (OrbitControls) tant qu'aucune pose n'est imposée
    const pose = intro ? null : poseCible.current;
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
      {/* le lustre (lumière de surface Blender, non exportable en glTF) */}
      <pointLight position={[0, 8.1, 0]} intensity={110} color="#ffd9a8" />
      {/* lumière de portrait pour l'accueil */}
      {maquette.fortuna && intro && intro !== "sortie" && (
        <pointLight position={[-1.3, 2.5, 6.8]} intensity={9} distance={6} color="#ffe4c2" />
      )}
      {maquette.fortuna && intro === "sortie" && !animationsReduites && (
        <>
          <Sparkles
            position={maquette.fortuna.centre}
            scale={[1.3, 2.4, 1.3]}
            count={90}
            size={5}
            speed={0.7}
            noise={1.2}
            color="#f5c84c"
          />
          <pointLight
            position={maquette.fortuna.centre}
            intensity={2.5}
            distance={5}
            color="#ffd27a"
          />
        </>
      )}
      <hemisphereLight args={["#f4efe6", "#0f3d2e", 0.3]} />
      <primitive
        object={scene}
        onClick={(e: ThreeEvent<MouseEvent>) => {
          const salle = porteTouchee(e.object);
          if (!salle || intro) return;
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
