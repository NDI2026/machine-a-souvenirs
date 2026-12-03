import { useState, type ReactNode } from "react";
import { Canvas } from "@react-three/fiber";
import {
  Environment,
  Lightformer,
  MeshReflectorMaterial,
  OrbitControls,
  PerformanceMonitor,
} from "@react-three/drei";
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import { BackSide } from "three";
import { THEME } from "../theme/theme";

export const RAYON_ROTONDE = 14;

/**
 * 🏛️ La rotonde (placeholder propre).
 * ✏️ Personne 3D du hub : remplacez librement le contenu de <Rotonde />.
 * La roulette et les portes sont passées en `children`.
 */
export function HubCanvas({ children }: { children: ReactNode }) {
  const [qualiteHaute, setQualiteHaute] = useState(true);

  return (
    <div className="canvas">
      <Canvas
        dpr={qualiteHaute ? [1, 1.5] : 1}
        camera={{ position: [0, 5.5, 10.5], fov: 55 }}
        gl={{ antialias: true }}
      >
        <PerformanceMonitor onDecline={() => setQualiteHaute(false)} />
        <color attach="background" args={[THEME.nuit]} />
        <fog attach="fog" args={[THEME.nuit, 12, 34]} />

        <Rotonde />
        {children}

        <OrbitControls
          target={[0, 0.5, 0]}
          enablePan={false}
          enableZoom={false}
          minPolarAngle={0.6}
          maxPolarAngle={1.25}
          rotateSpeed={0.5}
        />

        {qualiteHaute && (
          <EffectComposer>
            <Bloom luminanceThreshold={0.9} intensity={THEME.bloom} mipmapBlur />
            <Vignette eskil={false} offset={0.2} darkness={0.75} />
          </EffectComposer>
        )}
      </Canvas>
    </div>
  );
}

function Rotonde() {
  return (
    <group>
      <ambientLight intensity={0.25} />
      <pointLight position={[0, 7, 0]} intensity={60} color={THEME.or} distance={20} />

      {/* Reflets générés localement (aucun fichier HDR à télécharger) */}
      <Environment resolution={256}>
        <Lightformer form="ring" intensity={2} color={THEME.or} position={[0, 8, 0]} scale={6} />
        <Lightformer intensity={1} position={[0, 2, -12]} scale={[20, 3, 1]} />
      </Environment>

      {/* Sol de marbre réfléchissant */}
      <mesh rotation-x={-Math.PI / 2} position-y={0}>
        <circleGeometry args={[RAYON_ROTONDE, 64]} />
        <MeshReflectorMaterial
          blur={[300, 100]}
          resolution={1024}
          mixBlur={1}
          mixStrength={30}
          roughness={1}
          depthScale={1.2}
          minDepthThreshold={0.4}
          maxDepthThreshold={1.4}
          color={THEME.marbre}
          metalness={0.5}
        />
      </mesh>

      {/* Murs et coupole */}
      <mesh position-y={4.5}>
        <cylinderGeometry args={[RAYON_ROTONDE, RAYON_ROTONDE, 9, 64, 1, true]} />
        <meshStandardMaterial color={THEME.murs} side={BackSide} roughness={0.9} />
      </mesh>
      <mesh position-y={9}>
        <sphereGeometry args={[RAYON_ROTONDE, 64, 32, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color={THEME.murs} side={BackSide} roughness={1} />
      </mesh>

      {/* Moulures dorées lumineuses */}
      {[0.05, 9].map((y) => (
        <mesh key={y} position-y={y} rotation-x={Math.PI / 2}>
          <torusGeometry args={[RAYON_ROTONDE - 0.05, 0.06, 8, 128]} />
          <meshStandardMaterial
            color={THEME.or}
            emissive={THEME.or}
            emissiveIntensity={2.5}
            toneMapped={false}
          />
        </mesh>
      ))}
    </group>
  );
}
