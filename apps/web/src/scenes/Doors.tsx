import { useState } from "react";
import type { Salle } from "@mas/content";
import { curseur } from "../components/hooks";
import { RAYON_ROTONDE } from "./Hub";

interface Props {
  salles: Salle[];
  onChoisir: (salle: Salle) => void;
}

const RAYON_PORTES = RAYON_ROTONDE - 0.4;

/** Portes publiques (la salle secrète n'a pas de porte : on n'y entre que par la roulette). */
export const sallesAvecPorte = (salles: Salle[]) => salles.filter((s) => !s.secrete);

/** 🚪 Les portes 3D autour de la rotonde. */
export function Portes3D({ salles, onChoisir }: Props) {
  const publiques = sallesAvecPorte(salles);
  return (
    <group>
      {publiques.map((salle, i) => {
        const angle = (i / publiques.length) * Math.PI * 2 + Math.PI / publiques.length;
        return (
          <Porte
            key={salle.id}
            salle={salle}
            position={[Math.sin(angle) * RAYON_PORTES, 0, Math.cos(angle) * RAYON_PORTES]}
            rotationY={angle + Math.PI}
            onChoisir={onChoisir}
          />
        );
      })}
    </group>
  );
}

interface PorteProps {
  salle: Salle;
  position: [number, number, number];
  rotationY: number;
  onChoisir: (salle: Salle) => void;
}

function Porte({ salle, position, rotationY, onChoisir }: PorteProps) {
  const [survol, setSurvol] = useState(false);
  const halo = survol ? 3.5 : 1.4;

  return (
    <group
      position={position}
      rotation-y={rotationY}
      onClick={(e) => {
        e.stopPropagation();
        onChoisir(salle);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setSurvol(true);
        curseur(true);
      }}
      onPointerOut={() => {
        setSurvol(false);
        curseur(false);
      }}
    >
      {/* Piliers et linteau */}
      {[-1.3, 1.3].map((x) => (
        <mesh key={x} position={[x, 2.1, 0]}>
          <boxGeometry args={[0.35, 4.2, 0.35]} />
          <meshStandardMaterial color="#2a2140" metalness={0.6} roughness={0.4} />
        </mesh>
      ))}
      <mesh position={[0, 4.35, 0]}>
        <boxGeometry args={[3, 0.4, 0.4]} />
        <meshStandardMaterial color="#2a2140" metalness={0.6} roughness={0.4} />
      </mesh>
      {/* Néon de l'encadrement */}
      <mesh position={[0, 4.1, 0.2]}>
        <boxGeometry args={[2.3, 0.06, 0.06]} />
        <meshStandardMaterial
          color={salle.couleur}
          emissive={salle.couleur}
          emissiveIntensity={halo * 1.5}
          toneMapped={false}
        />
      </mesh>
      {/* Passage lumineux */}
      <mesh position={[0, 2, 0.05]}>
        <planeGeometry args={[2.25, 4]} />
        <meshStandardMaterial
          color={salle.couleur}
          emissive={salle.couleur}
          emissiveIntensity={halo * 0.35}
          transparent
          opacity={0.85}
        />
      </mesh>
    </group>
  );
}

/** Équivalent HTML des portes : accessible au clavier et aux lecteurs d'écran. */
export function PortesOverlay({ salles, onChoisir }: Props) {
  return (
    <nav className="portes" aria-label="Salles du musée">
      <p className="portes__titre">Aller directement dans une salle</p>
      {sallesAvecPorte(salles).map((salle) => (
        <button
          key={salle.id}
          className="porte-btn"
          style={{ ["--couleur-salle" as string]: salle.couleur }}
          onClick={() => onChoisir(salle)}
        >
          <span className="porte-btn__pastille" aria-hidden="true" />
          {salle.nom}
        </button>
      ))}
    </nav>
  );
}
