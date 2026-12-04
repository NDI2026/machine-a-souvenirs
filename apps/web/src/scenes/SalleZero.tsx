import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import {
  ASCII,
  Bloom,
  ChromaticAberration,
  EffectComposer,
  Glitch,
  Noise,
  Scanline,
  ToneMapping,
  Vignette,
} from "@react-three/postprocessing";
import { BlendFunction, GlitchMode, ToneMappingMode } from "postprocessing";
import { CanvasTexture, SRGBColorSpace, Vector2 } from "three";
import type { OeuvrePublique } from "@mas/content";
import { corrompre, ecranArchive } from "../logic/archives";
import { TABLEAUX, X_TABLEAU, Y_TABLEAU } from "../logic/salles";

/** Vert « phosphore » de la salle zéro (couleur de la salle dans salles.json). */
export const VERT_ZERO = "#22c55e";

/**
 * Mouvement de la caméra (0 = arrêtée devant une archive, 1 = en déplacement) :
 * mis à jour par la galerie, lu par les effets de corruption.
 */
export const etatCorruption = { mouvement: 1 };

const LARGEUR_ECRAN = 1.9;
const HAUTEUR_ECRAN = 1.36;
const POLICE = '"Menlo", "Consolas", "DejaVu Sans Mono", "Courier New", monospace';

/** Les 6 écrans d'archives, accrochés dans les niches (3 par mur). */
export function EcransArchives({ archives, actif }: { archives: OeuvrePublique[]; actif: number }) {
  return (
    <>
      {archives.slice(0, TABLEAUX.length).map((o, n) => (
        <EcranArchive
          key={o.id}
          oeuvre={o}
          numero={n + 1}
          place={TABLEAUX[n]!}
          actif={n === actif}
        />
      ))}
    </>
  );
}

function EcranArchive({
  oeuvre,
  numero,
  place,
  actif,
}: {
  oeuvre: OeuvrePublique;
  numero: number;
  place: { cote: -1 | 1; z: number };
  actif: boolean;
}) {
  const lignes = useMemo(() => ecranArchive(oeuvre, numero, 40), [oeuvre, numero]);
  // l'écran devant lequel on s'arrête montre l'affiche de l'archive, les autres sa fiche en ASCII
  const affiche = useAffiche(oeuvre.image);
  const montreAffiche = actif && affiche !== null;
  const { texture, dessiner } = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 1024;
    c.height = 734;
    const g = c.getContext("2d")!;
    const t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = 8;
    const dessiner = (taux: number, graine: number, image: HTMLImageElement | null) => {
      if (image) {
        dessinerAffiche(g, image, graine);
        t.needsUpdate = true;
        return;
      }
      const fond = g.createRadialGradient(512, 367, 80, 512, 367, 640);
      fond.addColorStop(0, "#06210f");
      fond.addColorStop(1, "#010803");
      g.fillStyle = fond;
      g.fillRect(0, 0, c.width, c.height);
      g.font = `600 30px ${POLICE}`;
      g.textBaseline = "top";
      g.fillStyle = VERT_ZERO;
      g.shadowColor = VERT_ZERO;
      g.shadowBlur = 10;
      const hauteurLigne = Math.min(36, (c.height - 40) / lignes.length);
      const largeurTexte = g.measureText("═".repeat(40)).width;
      const x0 = (c.width - largeurTexte) / 2;
      lignes.forEach((ligne, i) => {
        g.fillText(corrompre(ligne, taux, graine + i), x0, 20 + i * hauteurLigne);
      });
      // balayage d'écran cathodique
      g.shadowBlur = 0;
      g.fillStyle = "rgba(0, 0, 0, 0.22)";
      for (let y = 0; y < c.height; y += 4) g.fillRect(0, y, c.width, 2);
      t.needsUpdate = true;
    };
    return { texture: t, dessiner };
  }, [lignes]);

  useEffect(() => () => texture.dispose(), [texture]);

  // l'écran grésille : une partie des caractères (ou des lignes de l'image) se décale régulièrement
  const prochain = useRef(0);
  const horloge = useRef(0);
  useEffect(() => {
    prochain.current = 0; // redessine tout de suite quand l'affiche arrive ou qu'on change d'écran
  }, [montreAffiche]);
  useFrame((_, dt) => {
    const t = (horloge.current += dt);
    if (t < prochain.current) return;
    prochain.current = t + (actif ? 1.4 : 0.9) + hasard(t + numero) * 0.8;
    dessiner(
      actif ? 0.015 : 0.09,
      Math.floor(t * 10) + numero * 97,
      montreAffiche ? affiche : null,
    );
  });

  const rotation = place.cote < 0 ? Math.PI / 2 : -Math.PI / 2;
  return (
    <group position={[place.cote * X_TABLEAU, Y_TABLEAU, place.z]} rotation={[0, rotation, 0]}>
      {/* cadre noir de l'écran */}
      <mesh position={[0, 0, -0.03]}>
        <boxGeometry args={[LARGEUR_ECRAN + 0.12, HAUTEUR_ECRAN + 0.12, 0.05]} />
        <meshStandardMaterial color="#050505" roughness={0.35} metalness={0.4} />
      </mesh>
      <mesh>
        <planeGeometry args={[LARGEUR_ECRAN, HAUTEUR_ECRAN]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
      <pointLight
        position={[0, 0, 0.9]}
        color={VERT_ZERO}
        intensity={actif ? 2.2 : 0.8}
        distance={4.5}
      />
    </group>
  );
}

type EffetAscii = NonNullable<
  Extract<Parameters<typeof ASCII>[0]["ref"], { current: unknown }>["current"]
>;

/**
 * Post-traitement de la salle zéro : la salle se décompose en caractères ASCII quand on bouge
 * (et par rafales), avec grésillement, balayage et glitchs. Sans animation en mouvement réduit.
 */
export function EffetsCorruption({ animationsReduites }: { animationsReduites: boolean }) {
  const ascii = useRef<EffetAscii>(null);
  const opacite = useRef(1);
  const horloge = useRef(0);
  useFrame((_, dt) => {
    const t = (horloge.current += dt);
    const effet = ascii.current;
    if (!effet) return;
    const rafale =
      !animationsReduites && Math.sin(t * 0.7) + Math.sin(t * 1.9 + 1.3) > 1.72 ? 0.85 : 0;
    const vise = Math.max(Math.min(etatCorruption.mouvement * 1.6, 1), rafale, 0.55);
    opacite.current += (vise - opacite.current) * (1 - Math.exp(-dt * 6));
    effet.blendMode.opacity.value = opacite.current;
  });
  const decalage = useMemo(() => new Vector2(0.0014, 0.0009), []);
  return (
    <EffectComposer multisampling={0}>
      <Bloom luminanceThreshold={0.6} intensity={0.7} mipmapBlur />
      <ToneMapping mode={ToneMappingMode.NEUTRAL} />
      <ASCII
        ref={ascii}
        characters=" .:-=+*#%@"
        cellSize={9}
        color={VERT_ZERO}
        blendFunction={BlendFunction.NORMAL}
      />
      <ChromaticAberration offset={decalage} radialModulation={false} modulationOffset={0} />
      <Glitch
        active={!animationsReduites}
        mode={GlitchMode.SPORADIC}
        delay={new Vector2(3.5, 8)}
        duration={new Vector2(0.15, 0.45)}
        strength={new Vector2(0.08, 0.22)}
      />
      <Scanline density={1.3} opacity={0.12} />
      <Noise opacity={0.07} premultiply />
      <Vignette eskil={false} offset={0.2} darkness={0.75} />
    </EffectComposer>
  );
}

/** Charge l'affiche d'une archive (public/oeuvres/) ; null tant qu'elle n'est pas prête. */
function useAffiche(image: string | undefined): HTMLImageElement | null {
  const [pret, setPret] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    if (!image) return;
    let actif = true;
    const img = new Image();
    img.onload = () => {
      if (actif) setPret(img);
    };
    img.src = `/oeuvres/${image}`;
    return () => {
      actif = false;
    };
  }, [image]);
  return pret;
}

/** Nombre pseudo-aléatoire stable dans [0, 1[ (même graine, même grésillement). */
function hasard(graine: number): number {
  const x = Math.sin(graine * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

/** L'affiche plein écran, avec quelques bandes décalées et le balayage cathodique. */
export function dessinerAffiche(
  g: CanvasRenderingContext2D,
  image: HTMLImageElement,
  graine: number,
) {
  const { width: l, height: h } = g.canvas;
  const echelle = Math.max(l / image.width, h / image.height);
  const [w, hi] = [image.width * echelle, image.height * echelle];
  g.shadowBlur = 0;
  g.drawImage(image, (l - w) / 2, (h - hi) / 2, w, hi);
  for (let i = 0; i < 3; i++) {
    const y = Math.floor(hasard(graine + i) * h);
    const bande = 6 + Math.floor(hasard(graine + i + 10) * 30);
    const dx = Math.round((hasard(graine + i + 20) - 0.5) * 60);
    g.drawImage(g.canvas, 0, y, l, bande, dx, y, l, bande);
  }
  g.fillStyle = "rgba(0, 0, 0, 0.22)";
  for (let y = 0; y < h; y += 4) g.fillRect(0, y, l, 2);
}
