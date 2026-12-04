import { useRef, type ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import { DoubleSide, type Group } from "three";
import type { Artefact } from "@mas/content";

/**
 * Statuettes de musée dessinées en code, une par thème d'événement : or, bronze, marbre et une
 * touche de lumière. Elles tiennent dans un cube de 60 cm posé sur le socle (origine = dessus du socle).
 */

type V3 = [number, number, number];

const OR = { color: "#C8A04B", metalness: 1, roughness: 0.28 };
const BRONZE = { color: "#8A5A2B", metalness: 0.9, roughness: 0.42 };
const MARBRE = { color: "#EEE8DC", metalness: 0, roughness: 0.35 };
const NOIR = { color: "#0B0B0E", metalness: 0.6, roughness: 0.25 };

interface Matiere {
  color: string;
  metalness?: number;
  roughness?: number;
  /** Couleur qui éclaire d'elle-même (plasma, écran, néon) */
  lueur?: string;
  opacite?: number;
}

const lumineux = (color: string, lueur = color): Matiere => ({
  color,
  lueur,
  metalness: 0.1,
  roughness: 0.4,
});

/** Un maillage : géométrie (en enfant), matière, position, rotation, échelle. */
function P({
  m,
  p,
  r,
  s,
  children,
}: {
  m: Matiere;
  p?: V3;
  r?: V3;
  s?: V3 | number;
  children: ReactNode;
}) {
  return (
    <mesh position={p} rotation={r} scale={s} castShadow>
      {children}
      <meshStandardMaterial
        color={m.color}
        metalness={m.metalness ?? 0.2}
        roughness={m.roughness ?? 0.5}
        emissive={m.lueur ?? "#000000"}
        emissiveIntensity={m.lueur ? 1.6 : 0}
        transparent={m.opacite !== undefined}
        opacity={m.opacite ?? 1}
        side={m.opacite === undefined ? undefined : DoubleSide}
      />
    </mesh>
  );
}

/** Petite stèle dorée qui porte les objets « en lévitation ». */
function Tige({ h = 0.28 }: { h?: number }) {
  return (
    <>
      <P m={OR} p={[0, 0.02, 0]}>
        <cylinderGeometry args={[0.11, 0.13, 0.04, 32]} />
      </P>
      <P m={OR} p={[0, h / 2, 0]}>
        <cylinderGeometry args={[0.012, 0.012, h, 12]} />
      </P>
    </>
  );
}

const PI = Math.PI;

/** Plusieurs boîtes réparties en couronne (dents d'engrenage, branches de flocon…). */
function Couronne({ n, rayon, children }: { n: number; rayon: number; children: ReactNode }) {
  return (
    <>
      {Array.from({ length: n }, (_, i) => {
        const a = (i / n) * PI * 2;
        return (
          <group key={i} rotation={[0, 0, a]}>
            <group position={[0, rayon, 0]}>{children}</group>
          </group>
        );
      })}
    </>
  );
}

const FORMES: Record<Artefact, () => ReactNode> = {
  "trou-noir": () => (
    <>
      <Tige h={0.3} />
      <group position={[0, 0.36, 0]} rotation={[0.35, 0, 0.15]}>
        <P m={NOIR}>
          <sphereGeometry args={[0.1, 32, 16]} />
        </P>
        <P m={lumineux("#FFB347", "#FF7A1A")} r={[PI / 2, 0, 0]}>
          <torusGeometry args={[0.17, 0.035, 16, 64]} />
        </P>
        <P m={lumineux("#FFD9A0", "#FFB347")} r={[PI / 2, 0, 0]}>
          <torusGeometry args={[0.23, 0.008, 8, 64]} />
        </P>
      </group>
    </>
  ),
  helicoptere: () => (
    <>
      <P m={{ color: "#B4472A", roughness: 0.9 }} p={[0, 0.015, 0]}>
        <cylinderGeometry args={[0.24, 0.26, 0.03, 32]} />
      </P>
      {[0, 1, 2, 3].map((i) => {
        const a = (i * PI) / 2 + PI / 4;
        return (
          <P
            key={i}
            m={OR}
            p={[Math.cos(a) * 0.08, 0.08, Math.sin(a) * 0.08]}
            r={[Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4]}
          >
            <cylinderGeometry args={[0.006, 0.006, 0.14, 6]} />
          </P>
        );
      })}
      <P m={MARBRE} p={[0, 0.17, 0]} s={[1, 0.8, 1]}>
        <sphereGeometry args={[0.07, 24, 16]} />
      </P>
      <P m={OR} p={[0, 0.3, 0]}>
        <cylinderGeometry args={[0.008, 0.008, 0.22, 8]} />
      </P>
      <P m={OR} p={[0, 0.34, 0]}>
        <boxGeometry args={[0.5, 0.008, 0.035]} />
      </P>
      <P m={OR} p={[0, 0.4, 0]} r={[0, PI / 2, 0]}>
        <boxGeometry args={[0.5, 0.008, 0.035]} />
      </P>
    </>
  ),
  asteroide: () => (
    <>
      <Tige h={0.24} />
      <P
        m={{ ...BRONZE, roughness: 0.85 }}
        p={[0.05, 0.32, 0]}
        r={[0.4, 0.2, 0.1]}
        s={[1, 0.8, 0.9]}
      >
        <dodecahedronGeometry args={[0.13, 0]} />
      </P>
      <group position={[-0.2, 0.48, 0.05]} rotation={[0, 0, -0.6]}>
        <P m={OR}>
          <boxGeometry args={[0.05, 0.05, 0.05]} />
        </P>
        <P m={lumineux("#3B5BDB", "#1E3A8A")} p={[0, 0, 0.09]}>
          <boxGeometry args={[0.02, 0.005, 0.12]} />
        </P>
        <P m={lumineux("#3B5BDB", "#1E3A8A")} p={[0, 0, -0.09]}>
          <boxGeometry args={[0.02, 0.005, 0.12]} />
        </P>
      </group>
    </>
  ),
  "base-lunaire": () => (
    <>
      <P m={{ color: "#9A9A9A", roughness: 0.95 }} p={[0, 0.02, 0]}>
        <cylinderGeometry args={[0.26, 0.28, 0.04, 32]} />
      </P>
      {(
        [
          [0, 0.04, 0, 0.11],
          [0.15, 0.04, 0.06, 0.07],
          [-0.13, 0.04, 0.08, 0.06],
        ] as const
      ).map(([x, y, z, r], i) => (
        <P key={i} m={MARBRE} p={[x, y, z]}>
          <sphereGeometry args={[r, 32, 16, 0, PI * 2, 0, PI / 2]} />
        </P>
      ))}
      <P m={lumineux("#2F6FDB", "#1D4ED8")} p={[-0.1, 0.45, -0.1]}>
        <sphereGeometry args={[0.06, 24, 16]} />
      </P>
    </>
  ),
  "planete-rouge": () => (
    <>
      <Tige h={0.14} />
      <P m={{ color: "#C1440E", roughness: 0.85 }} p={[0, 0.34, 0]}>
        <sphereGeometry args={[0.2, 48, 32]} />
      </P>
      <P m={OR} p={[0, 0.34, 0]} r={[PI / 2.3, 0, 0]}>
        <torusGeometry args={[0.25, 0.008, 8, 64]} />
      </P>
      <P m={OR} p={[0.04, 0.6, 0]}>
        <cylinderGeometry args={[0.004, 0.004, 0.12, 6]} />
      </P>
      <P m={lumineux("#F5F5F5", "#FFFFFF")} p={[0.08, 0.64, 0]}>
        <boxGeometry args={[0.08, 0.045, 0.004]} />
      </P>
    </>
  ),
  blocs: () => (
    <>
      {(
        [
          [-0.1, 0, -0.1],
          [0, 0, -0.1],
          [0.1, 0, -0.1],
          [-0.1, 0, 0],
          [0, 0, 0],
          [0.1, 0, 0],
          [-0.1, 0, 0.1],
          [0, 0, 0.1],
          [0.1, 0, 0.1],
          [0, 0.1, 0],
          [0.1, 0.1, -0.1],
        ] as V3[]
      ).map(([x, y, z], i) => (
        <group key={i} position={[x, y + 0.05, z]}>
          <P m={{ color: "#7A5230", roughness: 0.9 }}>
            <boxGeometry args={[0.098, 0.098, 0.098]} />
          </P>
          <P m={{ color: "#4CAF50", roughness: 0.8 }} p={[0, 0.045, 0]}>
            <boxGeometry args={[0.1, 0.012, 0.1]} />
          </P>
        </group>
      ))}
      <P m={{ color: "#6B4423", roughness: 0.9 }} p={[-0.1, 0.25, 0.1]}>
        <boxGeometry args={[0.05, 0.2, 0.05]} />
      </P>
      <P m={{ color: "#2E7D32", roughness: 0.8 }} p={[-0.1, 0.4, 0.1]}>
        <boxGeometry args={[0.18, 0.14, 0.18]} />
      </P>
    </>
  ),
  medaille: () => (
    <>
      <Tige h={0.16} />
      <P m={lumineux("#1D4ED8", "#0B1E5B")} p={[-0.045, 0.43, 0]} r={[0, 0, -0.35]}>
        <boxGeometry args={[0.05, 0.22, 0.008]} />
      </P>
      <P m={lumineux("#DC2626", "#5B0B0B")} p={[0.045, 0.43, 0]} r={[0, 0, 0.35]}>
        <boxGeometry args={[0.05, 0.22, 0.008]} />
      </P>
      <P m={OR} p={[0, 0.25, 0.01]} r={[PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.1, 0.1, 0.02, 48]} />
      </P>
      <P m={OR} p={[0, 0.25, 0.022]}>
        <torusGeometry args={[0.075, 0.006, 8, 48]} />
      </P>
    </>
  ),
  flocon: () => (
    <>
      <Tige h={0.12} />
      <group position={[0, 0.34, 0]}>
        <Couronne n={6} rayon={0.1}>
          <P m={lumineux("#E0F2FE", "#7DD3FC")}>
            <boxGeometry args={[0.018, 0.2, 0.018]} />
          </P>
          <P m={lumineux("#E0F2FE", "#7DD3FC")} p={[0.03, 0.04, 0]} r={[0, 0, -0.8]}>
            <boxGeometry args={[0.012, 0.07, 0.012]} />
          </P>
          <P m={lumineux("#E0F2FE", "#7DD3FC")} p={[-0.03, 0.04, 0]} r={[0, 0, 0.8]}>
            <boxGeometry args={[0.012, 0.07, 0.012]} />
          </P>
        </Couronne>
        <P m={lumineux("#FFFFFF", "#BAE6FD")}>
          <octahedronGeometry args={[0.03, 0]} />
        </P>
      </group>
    </>
  ),
  hologramme: () => (
    <>
      <P m={NOIR} p={[0, 0.03, 0]}>
        <cylinderGeometry args={[0.16, 0.2, 0.06, 32]} />
      </P>
      <P m={lumineux("#67E8F9", "#22D3EE")} p={[0, 0.065, 0]} r={[PI / 2, 0, 0]}>
        <torusGeometry args={[0.14, 0.006, 8, 48]} />
      </P>
      <P m={{ ...lumineux("#67E8F9", "#06B6D4"), opacite: 0.35 }} p={[0, 0.3, 0]}>
        <cylinderGeometry args={[0.04, 0.15, 0.42, 32, 1, true]} />
      </P>
      <P
        m={{ ...lumineux("#A5F3FC", "#22D3EE"), opacite: 0.75 }}
        p={[0, 0.36, 0]}
        r={[0.3, 0.6, 0]}
      >
        <icosahedronGeometry args={[0.08, 0]} />
      </P>
    </>
  ),
  train: () => (
    <>
      <P m={NOIR} p={[0, 0.06, 0]}>
        <boxGeometry args={[0.5, 0.12, 0.22]} />
      </P>
      <group position={[0, 0.12, 0]} scale={1.25}>
        <P m={BRONZE} p={[0, 0.01, -0.04]}>
          <boxGeometry args={[0.56, 0.02, 0.015]} />
        </P>
        <P m={BRONZE} p={[0, 0.01, 0.04]}>
          <boxGeometry args={[0.56, 0.02, 0.015]} />
        </P>
        <P m={MARBRE} p={[-0.04, 0.08, 0]} r={[0, 0, PI / 2]}>
          <capsuleGeometry args={[0.05, 0.3, 8, 24]} />
        </P>
        <P m={MARBRE} p={[0.2, 0.08, 0]} r={[0, 0, -PI / 2]} s={[1, 1, 0.8]}>
          <coneGeometry args={[0.05, 0.16, 24]} />
        </P>
        <P m={lumineux("#1E3A8A", "#1D4ED8")} p={[-0.04, 0.09, 0]} r={[0, 0, PI / 2]}>
          <cylinderGeometry args={[0.052, 0.052, 0.32, 24, 1, true, PI * 0.35, PI * 0.3]} />
        </P>
      </group>
    </>
  ),
  voiture: () => (
    <>
      <P m={NOIR} p={[0, 0.06, 0]}>
        <boxGeometry args={[0.5, 0.12, 0.22]} />
      </P>
      <group position={[0, 0.12, 0]} scale={1.25}>
        <P m={MARBRE} p={[0, 0.08, 0]}>
          <boxGeometry args={[0.36, 0.07, 0.16]} />
        </P>
        <P
          m={{ ...lumineux("#93C5FD", "#1E40AF"), metalness: 0.6 }}
          p={[-0.02, 0.14, 0]}
          s={[1.6, 0.55, 0.9]}
        >
          <sphereGeometry args={[0.08, 24, 12, 0, PI * 2, 0, PI / 2]} />
        </P>
        {(
          [
            [0.11, 0.07],
            [0.11, -0.07],
            [-0.11, 0.07],
            [-0.11, -0.07],
          ] as const
        ).map(([x, z], i) => (
          <P key={i} m={NOIR} p={[x, 0.04, z * 1.15]} r={[PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.04, 0.04, 0.03, 20]} />
          </P>
        ))}
        <group position={[-0.24, 0.12, 0]}>
          <P m={{ ...lumineux("#7DD3FC", "#0EA5E9"), opacite: 0.8 }}>
            <sphereGeometry args={[0.03, 16, 12]} />
          </P>
          <P m={{ ...lumineux("#7DD3FC", "#0EA5E9"), opacite: 0.8 }} p={[0, 0.035, 0]}>
            <coneGeometry args={[0.029, 0.05, 16]} />
          </P>
        </group>
      </group>
    </>
  ),
  avion: () => (
    <>
      <Tige h={0.26} />
      <group position={[0, 0.34, 0]} rotation={[0, 0.5, 0.25]}>
        <P m={MARBRE} r={[0, 0, PI / 2]}>
          <capsuleGeometry args={[0.035, 0.36, 8, 20]} />
        </P>
        <P m={MARBRE}>
          <boxGeometry args={[0.1, 0.008, 0.48]} />
        </P>
        <P m={OR} p={[-0.18, 0.05, 0]}>
          <boxGeometry args={[0.06, 0.1, 0.008]} />
        </P>
        <P m={OR} p={[-0.18, 0, 0]}>
          <boxGeometry args={[0.05, 0.006, 0.16]} />
        </P>
        <P m={lumineux("#7DD3FC", "#38BDF8")} p={[0.03, 0, 0.13]} r={[0, 0, PI / 2]}>
          <cylinderGeometry args={[0.018, 0.018, 0.07, 12]} />
        </P>
        <P m={lumineux("#7DD3FC", "#38BDF8")} p={[0.03, 0, -0.13]} r={[0, 0, PI / 2]}>
          <cylinderGeometry args={[0.018, 0.018, 0.07, 12]} />
        </P>
      </group>
    </>
  ),
  arbre: () => (
    <>
      <P m={{ color: "#A8A29E", roughness: 0.8 }} p={[0, 0.02, 0]}>
        <cylinderGeometry args={[0.24, 0.26, 0.04, 32]} />
      </P>
      <P m={BRONZE} p={[0, 0.16, 0]}>
        <cylinderGeometry args={[0.025, 0.04, 0.26, 12]} />
      </P>
      {(
        [
          [0, 0.38, 0, 0.13],
          [0.09, 0.32, 0.03, 0.09],
          [-0.08, 0.33, -0.04, 0.1],
          [0, 0.47, 0.02, 0.08],
        ] as const
      ).map(([x, y, z, r], i) => (
        <P key={i} m={{ color: "#3F8F3A", roughness: 0.7 }} p={[x, y, z]}>
          <icosahedronGeometry args={[r, 1]} />
        </P>
      ))}
      <P m={OR} p={[0.17, 0.06, 0.1]} r={[PI / 2, 0, 0.3]}>
        <torusGeometry args={[0.035, 0.005, 8, 24]} />
      </P>
      <P m={OR} p={[0.1, 0.06, 0.14]} r={[PI / 2, 0, 0.3]}>
        <torusGeometry args={[0.035, 0.005, 8, 24]} />
      </P>
    </>
  ),
  smartphone: () => (
    <>
      <P m={OR} p={[0, 0.015, 0]}>
        <boxGeometry args={[0.18, 0.03, 0.12]} />
      </P>
      <group position={[0, 0.25, 0]} rotation={[-0.15, 0, 0]}>
        <P m={NOIR}>
          <boxGeometry args={[0.2, 0.4, 0.02]} />
        </P>
        <P m={lumineux("#1E293B", "#38BDF8")} p={[0, 0.01, 0.0105]}>
          <planeGeometry args={[0.18, 0.34]} />
        </P>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <P
            key={i}
            m={lumineux("#F59E0B", "#F59E0B")}
            p={[-0.05 + (i % 3) * 0.05, 0.1 - Math.floor(i / 3) * 0.06, 0.012]}
          >
            <boxGeometry args={[0.03, 0.03, 0.002]} />
          </P>
        ))}
      </group>
    </>
  ),
  piece: () => (
    <>
      <Tige h={0.1} />
      <group position={[0, 0.27, 0]}>
        <P m={OR} r={[PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.16, 0.16, 0.035, 64]} />
        </P>
        <P m={OR} p={[0, 0, 0.02]}>
          <torusGeometry args={[0.135, 0.008, 8, 64]} />
        </P>
        <P m={lumineux("#FCD34D", "#F59E0B")} p={[0, 0, 0.022]}>
          <boxGeometry args={[0.02, 0.15, 0.01]} />
        </P>
        <P m={lumineux("#FCD34D", "#F59E0B")} p={[0.01, 0.035, 0.022]} r={[0, 0, -PI / 2]}>
          <torusGeometry args={[0.035, 0.012, 8, 24, PI]} />
        </P>
        <P m={lumineux("#FCD34D", "#F59E0B")} p={[0.01, -0.035, 0.022]} r={[0, 0, -PI / 2]}>
          <torusGeometry args={[0.035, 0.012, 8, 24, PI]} />
        </P>
      </group>
    </>
  ),
  engrenage: () => (
    <>
      <Tige h={0.12} />
      <group position={[0, 0.3, 0]}>
        <P m={{ color: "#B7410E", metalness: 0.85, roughness: 0.45 }} r={[PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.14, 0.14, 0.05, 48]} />
        </P>
        <Couronne n={12} rayon={0.155}>
          <P m={{ color: "#B7410E", metalness: 0.85, roughness: 0.45 }}>
            <boxGeometry args={[0.04, 0.05, 0.05]} />
          </P>
        </Couronne>
        <P m={NOIR} r={[PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.05, 0.05, 0.06, 32]} />
        </P>
      </group>
    </>
  ),
  cerveau: () => (
    <>
      <Tige h={0.2} />
      <group position={[0, 0.36, 0]}>
        <P
          m={{ color: "#E9D5FF", metalness: 0.3, roughness: 0.4 }}
          p={[-0.045, 0, 0]}
          s={[0.8, 0.85, 1.2]}
        >
          <sphereGeometry args={[0.1, 32, 24]} />
        </P>
        <P
          m={{ color: "#E9D5FF", metalness: 0.3, roughness: 0.4 }}
          p={[0.045, 0, 0]}
          s={[0.8, 0.85, 1.2]}
        >
          <sphereGeometry args={[0.1, 32, 24]} />
        </P>
        {[0, 1, 2].map((i) => (
          <P key={i} m={lumineux("#C084FC", "#A855F7")} r={[PI / 2 + i * 0.9, i * 0.7, 0]}>
            <torusGeometry args={[0.16, 0.004, 6, 64]} />
          </P>
        ))}
      </group>
    </>
  ),
  coeur: () => (
    <>
      <Tige h={0.16} />
      <group position={[0, 0.32, 0]}>
        <P m={lumineux("#E11D48", "#9F1239")} p={[-0.055, 0.03, 0]}>
          <sphereGeometry args={[0.075, 32, 24]} />
        </P>
        <P m={lumineux("#E11D48", "#9F1239")} p={[0.055, 0.03, 0]}>
          <sphereGeometry args={[0.075, 32, 24]} />
        </P>
        <P m={lumineux("#E11D48", "#9F1239")} p={[0, -0.07, 0]} r={[PI, 0, 0]} s={[1, 1, 0.62]}>
          <coneGeometry args={[0.122, 0.17, 32]} />
        </P>
      </group>
      <P m={OR} p={[0, 0.32, -0.06]} r={[0, 0, PI / 2]}>
        <torusGeometry args={[0.2, 0.006, 8, 64, PI]} />
      </P>
    </>
  ),
  bulles: () => (
    <>
      <Tige h={0.16} />
      {(
        [
          [-0.08, 0.3, "#FDE68A", "#F59E0B", 1],
          [0.09, 0.44, "#BFDBFE", "#3B82F6", -1],
        ] as const
      ).map(([x, y, c, l, sens], i) => (
        <group key={i} position={[x, y, 0]}>
          <P m={lumineux(c, l)} s={[1.3, 0.8, 0.4]}>
            <sphereGeometry args={[0.1, 32, 16]} />
          </P>
          <P m={lumineux(c, l)} p={[sens * 0.06, -0.08, 0]} r={[0, 0, sens * 0.5 + PI]}>
            <coneGeometry args={[0.025, 0.06, 12]} />
          </P>
        </group>
      ))}
    </>
  ),
  atome: () => (
    <>
      <Tige h={0.2} />
      <group position={[0, 0.36, 0]}>
        <P m={lumineux("#FDE68A", "#F59E0B")}>
          <sphereGeometry args={[0.045, 24, 16]} />
        </P>
        {[0, 1, 2].map((i) => (
          <group key={i} rotation={[PI / 2, (i * PI) / 3, 0]}>
            <group rotation={[0.9, 0, 0]}>
              <P m={OR}>
                <torusGeometry args={[0.17, 0.005, 6, 64]} />
              </P>
              <P m={lumineux("#67E8F9", "#06B6D4")} p={[0.17, 0, 0]}>
                <sphereGeometry args={[0.018, 12, 8]} />
              </P>
            </group>
          </group>
        ))}
      </group>
    </>
  ),
  globe: () => (
    <>
      <Tige h={0.1} />
      <group position={[0, 0.32, 0]} rotation={[0, 0, 0.41]}>
        <P m={{ color: "#1D4ED8", metalness: 0.3, roughness: 0.35 }}>
          <sphereGeometry args={[0.17, 48, 32]} />
        </P>
        <P m={{ color: "#16A34A", roughness: 0.7 }} p={[0.05, 0.06, 0.12]} s={[1.3, 1, 0.6]}>
          <sphereGeometry args={[0.07, 16, 12]} />
        </P>
        <P m={{ color: "#16A34A", roughness: 0.7 }} p={[-0.11, -0.03, 0.08]} s={[0.8, 1.4, 0.6]}>
          <sphereGeometry args={[0.06, 16, 12]} />
        </P>
        <P m={OR} r={[0, PI / 2, 0]}>
          <torusGeometry args={[0.2, 0.008, 8, 64]} />
        </P>
      </group>
    </>
  ),
  vague: () => (
    <>
      <P m={{ color: "#0E7490", metalness: 0.4, roughness: 0.3 }} p={[0, 0.03, 0]}>
        <boxGeometry args={[0.46, 0.06, 0.2]} />
      </P>
      {[0, 1, 2].map((i) => (
        <P
          key={i}
          m={{ ...lumineux("#22D3EE", "#0891B2"), metalness: 0.4 }}
          p={[0.04 - i * 0.04, 0.2 - i * 0.02, 0.06 - i * 0.06]}
          r={[0, 0, -0.4]}
          s={1 - i * 0.18}
        >
          <torusGeometry args={[0.14, 0.035, 12, 48, PI * 1.35]} />
        </P>
      ))}
      <P m={{ color: "#E0F2FE", roughness: 0.4 }} p={[0.1, 0.33, 0]}>
        <sphereGeometry args={[0.03, 12, 8]} />
      </P>
    </>
  ),
  corail: () => (
    <>
      <P m={{ color: "#D6C7A1", roughness: 0.95 }} p={[0, 0.03, 0]} s={[1, 0.5, 1]}>
        <sphereGeometry args={[0.18, 24, 12, 0, PI * 2, 0, PI / 2]} />
      </P>
      {(
        [
          [0, 0, 0.42, "#FB7185"],
          [0.08, 0.5, 0.34, "#F97316"],
          [-0.08, -0.6, 0.3, "#E879F9"],
          [0.02, 1.2, 0.26, "#FB923C"],
          [-0.04, 2.2, 0.28, "#F472B6"],
        ] as const
      ).map(([x, a, h, c], i) => (
        <group
          key={i}
          position={[x, 0.08, 0]}
          rotation={[Math.sin(a) * 0.4, a, Math.cos(a) * 0.35]}
        >
          <P m={lumineux(c, c)} p={[0, h / 2, 0]}>
            <cylinderGeometry args={[0.012, 0.022, h, 8]} />
          </P>
          <P m={lumineux(c, c)} p={[0, h, 0]}>
            <sphereGeometry args={[0.022, 12, 8]} />
          </P>
        </group>
      ))}
    </>
  ),
  tokamak: () => (
    <>
      <P m={OR} p={[0, 0.03, 0]}>
        <cylinderGeometry args={[0.2, 0.22, 0.06, 32]} />
      </P>
      <group position={[0, 0.2, 0]}>
        <P m={{ color: "#CBD5E1", metalness: 0.5, roughness: 0.35 }} r={[PI / 2, 0, 0]}>
          <torusGeometry args={[0.16, 0.06, 24, 64, PI]} />
        </P>
        <P m={lumineux("#F9A8D4", "#EC4899")} r={[PI / 2, 0, 0]}>
          <torusGeometry args={[0.16, 0.045, 16, 64]} />
        </P>
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
          const a = (i * PI) / 4;
          return (
            <P key={i} m={OR} p={[Math.cos(a) * 0.16, 0, Math.sin(a) * 0.16]} r={[0, -a, 0]}>
              <torusGeometry args={[0.075, 0.01, 8, 32]} />
            </P>
          );
        })}
      </group>
    </>
  ),
  goutte: () => (
    <>
      <Tige h={0.12} />
      <group position={[0, 0.3, 0]}>
        <P m={{ ...lumineux("#7DD3FC", "#0284C7"), opacite: 0.85 }}>
          <sphereGeometry args={[0.12, 48, 32]} />
        </P>
        <P m={{ ...lumineux("#7DD3FC", "#0284C7"), opacite: 0.85 }} p={[0, 0.15, 0]}>
          <coneGeometry args={[0.104, 0.2, 48, 1, true]} />
        </P>
      </group>
    </>
  ),
  croissant: () => (
    <>
      <P m={NOIR} p={[0, 0.02, 0]}>
        <boxGeometry args={[0.3, 0.04, 0.14]} />
      </P>
      <P m={lumineux("#1E293B", "#38BDF8")} p={[0, 0.1, -0.05]} r={[-0.25, 0, 0]}>
        <boxGeometry args={[0.26, 0.16, 0.01]} />
      </P>
      <P m={lumineux("#FDE68A", "#FBBF24")} p={[0, 0.4, 0]} r={[0, 0, PI * 0.15]}>
        <torusGeometry args={[0.12, 0.035, 16, 48, PI * 1.2]} />
      </P>
      <P m={lumineux("#FFFFFF", "#FDE68A")} p={[0.15, 0.52, 0]}>
        <octahedronGeometry args={[0.022, 0]} />
      </P>
    </>
  ),
  bouclier: () => (
    <>
      <Tige h={0.1} />
      <group position={[0, 0.34, 0]}>
        <P m={OR} p={[0, 0.07, 0]}>
          <boxGeometry args={[0.3, 0.14, 0.04]} />
        </P>
        <P m={OR} p={[0, -0.1, 0]} r={[PI, 0, 0]} s={[1, 1, 0.27]}>
          <coneGeometry args={[0.15, 0.2, 4, 1, false, PI / 4]} />
        </P>
        <P m={lumineux("#C084FC", "#9333EA")} p={[0, 0.02, 0.025]}>
          <boxGeometry args={[0.05, 0.22, 0.01]} />
        </P>
        <P m={lumineux("#C084FC", "#9333EA")} p={[0, 0.07, 0.025]}>
          <boxGeometry args={[0.2, 0.045, 0.01]} />
        </P>
      </group>
    </>
  ),
  anneaux: () => (
    <>
      <Tige h={0.12} />
      <P m={OR} p={[-0.06, 0.3, 0]} r={[0, 0.5, 0]}>
        <torusGeometry args={[0.11, 0.022, 16, 64]} />
      </P>
      <P m={{ ...OR, color: "#E5C07B" }} p={[0.06, 0.3, 0]} r={[0, -0.5, 0]}>
        <torusGeometry args={[0.11, 0.022, 16, 64]} />
      </P>
      <P m={lumineux("#F0F9FF", "#BAE6FD")} p={[0.06, 0.43, 0]}>
        <octahedronGeometry args={[0.025, 0]} />
      </P>
    </>
  ),
  hashtag: () => (
    <>
      <Tige h={0.1} />
      <group position={[0, 0.32, 0]} rotation={[0, 0, 0]}>
        {[-1, 1].map((s) => (
          <P
            key={`v${s}`}
            m={lumineux("#F472B6", "#DB2777")}
            p={[s * 0.05, 0, 0]}
            r={[0, 0, -0.15]}
          >
            <boxGeometry args={[0.03, 0.3, 0.03]} />
          </P>
        ))}
        {[-1, 1].map((s) => (
          <P key={`h${s}`} m={lumineux("#F472B6", "#DB2777")} p={[0, s * 0.05, 0]}>
            <boxGeometry args={[0.3, 0.03, 0.03]} />
          </P>
        ))}
      </group>
    </>
  ),
  balance: () => (
    <>
      <P m={OR} p={[0, 0.02, 0]}>
        <cylinderGeometry args={[0.1, 0.12, 0.04, 32]} />
      </P>
      <P m={OR} p={[0, 0.24, 0]}>
        <cylinderGeometry args={[0.012, 0.016, 0.44, 12]} />
      </P>
      <P m={OR} p={[0, 0.45, 0]}>
        <boxGeometry args={[0.46, 0.014, 0.014]} />
      </P>
      <P m={lumineux("#FDE68A", "#F59E0B")} p={[0, 0.48, 0]}>
        <sphereGeometry args={[0.022, 16, 12]} />
      </P>
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 0.22, 0.45, 0]}>
          <P m={OR} p={[0, -0.08, 0]}>
            <cylinderGeometry args={[0.002, 0.002, 0.16, 4]} />
          </P>
          <P m={OR} p={[0, -0.17, 0]}>
            <sphereGeometry args={[0.07, 32, 8, 0, PI * 2, PI / 2, PI / 2]} />
          </P>
        </group>
      ))}
    </>
  ),
  parchemin: () => (
    <>
      <Tige h={0.1} />
      <group position={[0, 0.32, 0]} rotation={[-0.2, 0, 0]}>
        {[-1, 1].map((s) => (
          <group key={s} position={[s * 0.085, 0, 0]}>
            <P m={{ color: "#F3E9D2", roughness: 0.85 }}>
              <boxGeometry args={[0.15, 0.24, 0.004]} />
            </P>
            {[-1, 1].map((h) => (
              <P key={h} m={OR} p={[0, h * 0.125, 0]} r={[0, 0, PI / 2]}>
                <cylinderGeometry args={[0.014, 0.014, 0.17, 12]} />
              </P>
            ))}
            {[0, 1, 2, 3].map((l) => (
              <P key={l} m={NOIR} p={[0, 0.06 - l * 0.04, 0.003]}>
                <boxGeometry args={[0.1, 0.006, 0.001]} />
              </P>
            ))}
          </group>
        ))}
        <P m={MARBRE} p={[0.05, 0.12, 0.05]} r={[0.3, 0, -0.5]}>
          <coneGeometry args={[0.018, 0.2, 8]} />
        </P>
      </group>
    </>
  ),
  trophee: () => (
    <>
      <P m={NOIR} p={[0, 0.04, 0]}>
        <boxGeometry args={[0.16, 0.08, 0.16]} />
      </P>
      <P m={OR} p={[0, 0.13, 0]}>
        <cylinderGeometry args={[0.02, 0.035, 0.1, 16]} />
      </P>
      <P m={OR} p={[0, 0.27, 0]}>
        <cylinderGeometry args={[0.11, 0.035, 0.2, 32, 1, true]} />
      </P>
      {[-1, 1].map((s) => (
        <P key={s} m={OR} p={[s * 0.11, 0.29, 0]} r={[0, 0, (s * PI) / 2]}>
          <torusGeometry args={[0.04, 0.008, 8, 24, PI]} />
        </P>
      ))}
    </>
  ),
};

interface Props {
  type?: Artefact;
  animationsReduites?: boolean;
  /** Agrandissement (1 = 60 cm de haut environ) */
  echelle?: number;
}

/** Statuette de l'événement, qui tourne lentement sur elle-même comme sur un présentoir. */
export function Statuette({ type, animationsReduites = false, echelle = 1 }: Props) {
  const ref = useRef<Group>(null);
  useFrame((_, dt) => {
    if (ref.current && !animationsReduites) ref.current.rotation.y += dt * 0.35;
  });
  const forme = type ? FORMES[type] : undefined;
  return (
    <group ref={ref} name={`Statuette:${type ?? "provisoire"}`} scale={echelle}>
      {forme ? (
        forme()
      ) : (
        <P m={{ ...OR, roughness: 0.3, metalness: 0.9 }} p={[0, 0.42, 0]}>
          <icosahedronGeometry args={[0.3, 0]} />
        </P>
      )}
    </group>
  );
}
