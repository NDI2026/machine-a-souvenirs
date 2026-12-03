import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type { Group } from "three";
import type { Salle } from "@mas/content";
import {
  CASES,
  PAS,
  angleBilleCible,
  interpolerRotation,
  rotationPlateauCible,
} from "@mas/core/roulette";
import { THEME } from "../theme/theme";

const RAYON = 3;
const RAYON_BILLE = 2.55;
const DUREE_S = 4.2;

export interface Lancer {
  /** Index de la case tirée par le serveur */
  index: number;
  /** Identifiant unique du lancer (relance l'animation même si la case est identique) */
  id: number;
}

interface Props {
  salles: Salle[];
  lancer: Lancer | null;
  onArret: (lancer: Lancer) => void;
}

interface Animation {
  debut: number;
  plateauDe: number;
  plateauVers: number;
  billeDe: number;
  billeVers: number;
  lancer: Lancer;
}

/**
 * 🎰 Roulette géante du hub.
 * Le serveur tire la case ; ici on calcule seulement l'animation pour que la bille
 * tombe exactement dessus (voir rotationPlateauCible / angleBilleCible dans @mas/core).
 */
export function Roulette({ salles, lancer, onArret }: Props) {
  const plateau = useRef<Group>(null);
  const bille = useRef<Group>(null);
  const angleBille = useRef(0);
  const anim = useRef<Animation | null>(null);
  const demarrage = useRef<Lancer | null>(null);
  const couleurs = CASES.map((id) => salles.find((s) => s.id === id)?.couleur ?? THEME.zero);

  useEffect(() => {
    demarrage.current = lancer;
  }, [lancer]);

  useFrame(({ clock }, dt) => {
    const p = plateau.current;
    const b = bille.current;
    if (!p || !b) return;

    // Nouveau lancer demandé : on prépare l'animation
    const demande = demarrage.current;
    if (demande && anim.current?.lancer.id !== demande.id) {
      anim.current = {
        debut: clock.elapsedTime,
        plateauDe: p.rotation.y,
        plateauVers: rotationPlateauCible(p.rotation.y, demande.index),
        billeDe: angleBille.current,
        billeVers: angleBilleCible(angleBille.current),
        lancer: demande,
      };
    }

    const a = anim.current;
    if (a && a.lancer === demande) {
      const t = (clock.elapsedTime - a.debut) / DUREE_S;
      p.rotation.y = interpolerRotation(a.plateauDe, a.plateauVers, t);
      angleBille.current = interpolerRotation(a.billeDe, a.billeVers, t);
      if (t >= 1) {
        demarrage.current = null;
        onArret(a.lancer);
      }
    } else if (!a) {
      p.rotation.y += dt * 0.08; // rotation lente tant qu'on n'a pas encore joué
    }
    // Après un lancer, le plateau reste immobile sur la case gagnante.

    b.position.set(
      Math.sin(angleBille.current) * RAYON_BILLE,
      0.32,
      Math.cos(angleBille.current) * RAYON_BILLE,
    );
  });

  return (
    <group position-y={0.02}>
      {/* Socle */}
      <mesh position-y={0.1}>
        <cylinderGeometry args={[RAYON + 0.45, RAYON + 0.6, 0.2, 64]} />
        <meshStandardMaterial color="#20160a" metalness={0.8} roughness={0.35} />
      </mesh>
      <mesh position-y={0.22} rotation-x={Math.PI / 2}>
        <torusGeometry args={[RAYON + 0.3, 0.08, 12, 96]} />
        <meshStandardMaterial
          color={THEME.or}
          emissive={THEME.or}
          emissiveIntensity={1.6}
          toneMapped={false}
        />
      </mesh>

      {/* Plateau tournant : une case par salle (0 = salle secrète) */}
      <group ref={plateau} position-y={0.22}>
        {couleurs.map((couleur, k) => (
          <group key={CASES[k]} rotation-y={k * PAS}>
            <mesh rotation-x={-Math.PI / 2}>
              <circleGeometry args={[RAYON, 24, -Math.PI / 2 - PAS / 2 + 0.01, PAS - 0.02]} />
              <meshStandardMaterial
                color={couleur}
                emissive={couleur}
                emissiveIntensity={k === 0 ? 1.4 : 0.55}
                toneMapped={k !== 0}
              />
            </mesh>
          </group>
        ))}
        <mesh position-y={0.15}>
          <cylinderGeometry args={[0.6, 0.8, 0.3, 32]} />
          <meshStandardMaterial color={THEME.or} metalness={1} roughness={0.25} />
        </mesh>
      </group>

      {/* Repère : la case qui s'arrête devant lui est la gagnante */}
      <mesh position={[0, 0.55, RAYON + 0.35]} rotation-x={Math.PI}>
        <coneGeometry args={[0.18, 0.4, 16]} />
        <meshStandardMaterial
          color={THEME.or}
          emissive={THEME.or}
          emissiveIntensity={3}
          toneMapped={false}
        />
      </mesh>

      {/* Bille */}
      <group ref={bille}>
        <mesh>
          <sphereGeometry args={[0.16, 24, 24]} />
          <meshStandardMaterial
            color="#ffffff"
            emissive="#ffffff"
            emissiveIntensity={1.5}
            toneMapped={false}
          />
        </mesh>
      </group>
    </group>
  );
}
