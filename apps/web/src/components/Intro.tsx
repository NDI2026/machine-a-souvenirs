import { useEffect, useRef, useState } from "react";
import type { EtapeIntro } from "../logic/intro";

/** Ce que Fortuna dit au visiteur qui arrive (une réplique par clic). */
export const REPLIQUES_INTRO = [
  "Bonsoir, et bienvenue à la Machine à Souvenirs. Je suis Fortuna, votre hôtesse.",
  "Vous revenez de 2046, et vos souvenirs du futur s'effacent déjà. Ici, nous gardons les plus belles réussites de l'Humanité, de 2006 à 2046.",
  "Six salles vous attendent. Faites tourner la roulette, elle choisira la vôtre… ou poussez directement une porte. Faites vos jeux !",
];

/** Caractères révélés par seconde (effet machine à écrire). */
const VITESSE = 48;

interface Props {
  /** Étape en cours : vol d'arrivée (carton-titre), accueil (dialogue) ou sortie */
  etape: EtapeIntro;
  ligne: number;
  animationsReduites: boolean;
  onSuivant: () => void;
  onPasser: () => void;
}

/**
 * Habillage de l'intro par-dessus la scène : bandes cinéma, carton-titre pendant le vol de la
 * caméra, puis la boîte de dialogue de Fortuna.
 */
export function Intro({ etape, ligne, animationsReduites, onSuivant, onPasser }: Readonly<Props>) {
  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      if (e.key === "Escape") onPasser();
    };
    window.addEventListener("keydown", touche);
    return () => window.removeEventListener("keydown", touche);
  }, [onPasser]);

  return (
    <div
      className={`intro intro--${etape}`}
      role="dialog"
      aria-modal="true"
      aria-label="Bienvenue à la Machine à Souvenirs"
    >
      <div className="intro__bande intro__bande--haut" aria-hidden="true" />
      <div className="intro__bande intro__bande--bas" aria-hidden="true" />

      <div className="intro__carton" aria-hidden={etape !== "arrivee"}>
        <p className="intro__surtitre">Bienvenue au casino du temps</p>
        <h1 className="intro__titre">Machine à Souvenirs</h1>
        <p className="intro__sous-titre">Le musée des réussites de l'Humanité · 2006 → 2046</p>
      </div>

      {etape === "accueil" && (
        <Dialogue
          key={ligne}
          ligne={ligne}
          animationsReduites={animationsReduites}
          onSuivant={onSuivant}
        />
      )}

      {etape !== "sortie" && (
        <button className="intro__passer" type="button" onClick={onPasser}>
          Passer l'intro
        </button>
      )}
    </div>
  );
}

/** Une réplique de Fortuna, tapée lettre à lettre (un clic l'affiche en entier, le suivant avance). */
function Dialogue({
  ligne,
  animationsReduites,
  onSuivant,
}: Readonly<Pick<Props, "ligne" | "animationsReduites" | "onSuivant">>) {
  const texte = REPLIQUES_INTRO[ligne] ?? "";
  const [visibles, setVisibles] = useState(animationsReduites ? texte.length : 0);
  const bouton = useRef<HTMLButtonElement>(null);
  const complet = visibles >= texte.length;

  useEffect(() => {
    bouton.current?.focus();
    if (animationsReduites) return;
    const debut = performance.now();
    const id = window.setInterval(() => {
      const n = Math.floor(((performance.now() - debut) / 1000) * VITESSE);
      setVisibles((v) => Math.max(v, Math.min(n, texte.length)));
      if (n >= texte.length) window.clearInterval(id);
    }, 30);
    return () => window.clearInterval(id);
  }, [texte, animationsReduites]);

  const avancer = () => (complet ? onSuivant() : setVisibles(texte.length));

  return (
    <section className="intro__dialogue" aria-label="Fortuna vous accueille" onClick={avancer}>
      <p className="intro__nom">Fortuna</p>
      <p className="intro__replique">
        <span aria-hidden="true">{texte.slice(0, visibles)}</span>
        <span className="intro__reste" aria-hidden="true">
          {texte.slice(visibles)}
        </span>
        <span className="sr-only" aria-live="polite">
          {texte}
        </span>
      </p>
      <div className="intro__pied">
        <span className="intro__points" aria-hidden="true">
          {REPLIQUES_INTRO.map((_, i) => (
            <i key={i} className={i <= ligne ? "actif" : ""} />
          ))}
        </span>
        <button
          ref={bouton}
          className="btn btn--principal"
          onClick={(e) => {
            e.stopPropagation();
            avancer();
          }}
        >
          {ligne === REPLIQUES_INTRO.length - 1 ? "Entrer dans le casino" : "Suivant"}
        </button>
      </div>
    </section>
  );
}
