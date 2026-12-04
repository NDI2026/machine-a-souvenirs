import { useCallback, useEffect, useRef, useState } from "react";

/** Musique d'ambiance de la rotonde (« Hotel Restaurant », andriih, licence Pixabay). */
export const MUSIQUE_AMBIANCE = "/sons/ambiance.mp3";
/** Choix du visiteur, gardé d'une visite à l'autre (valeur constante, aucune donnée personnelle). */
export const CLE_MUSIQUE = "mas:musique";
/** Volume bas : un fond sonore, sous le chuchotement du lancer. */
export const VOLUME_AMBIANCE = 0.25;

const GESTES = ["pointerdown", "keydown"] as const;

function lirePreference(): boolean {
  try {
    return localStorage.getItem(CLE_MUSIQUE) !== "non";
  } catch {
    return true;
  }
}

function ecrirePreference(active: boolean): void {
  try {
    localStorage.setItem(CLE_MUSIQUE, active ? "oui" : "non");
  } catch {
    // Stockage bloqué : le choix vaut pour cette page seulement.
  }
}

/** Lance la lecture ; renvoie false si le navigateur la refuse (pas encore de geste du visiteur). */
async function lire(son: HTMLAudioElement): Promise<boolean> {
  try {
    await son.play();
    return true;
  } catch {
    return false;
  }
}

/**
 * Musique de fond en boucle. Les navigateurs interdisent le son avant un geste du visiteur :
 * si la lecture est refusée, on réessaie au premier clic ou à la première touche.
 * La musique se met en pause quand l'onglet est masqué.
 */
export function useMusiqueAmbiance(url = MUSIQUE_AMBIANCE) {
  const [active, setActive] = useState(lirePreference);
  const son = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const audio = new Audio(url);
    audio.loop = true;
    audio.volume = VOLUME_AMBIANCE;
    son.current = audio;
    return () => {
      audio.pause();
      son.current = null;
    };
  }, [url]);

  useEffect(() => {
    const audio = son.current;
    if (!audio) return;
    if (!active) {
      audio.pause();
      return;
    }

    let fini = false;
    // Certains gestes (Échap, Tab…) ne débloquent pas le son : on n'arrête d'écouter qu'une fois la lecture partie.
    const auGeste = (e: Event) => {
      // Un clic sur le bouton musique le bascule lui-même : ne pas lancer le son juste avant de le couper.
      if (fini || document.hidden || (e.target as Element | null)?.closest?.(".btn-musique"))
        return;
      void lire(audio).then((ok) => ok && retirer());
    };
    const retirer = () => GESTES.forEach((g) => window.removeEventListener(g, auGeste));
    const surVisibilite = () => {
      if (document.hidden) audio.pause();
      else void lire(audio);
    };

    void lire(audio).then((ok) => {
      if (!ok && !fini) GESTES.forEach((g) => window.addEventListener(g, auGeste));
    });
    document.addEventListener("visibilitychange", surVisibilite);

    return () => {
      fini = true;
      retirer();
      document.removeEventListener("visibilitychange", surVisibilite);
    };
  }, [active]);

  const basculer = useCallback(() => {
    ecrirePreference(!active);
    setActive(!active);
  }, [active]);

  return { active, basculer };
}

/** Bouton toujours visible (intro comprise) pour couper ou remettre la musique. */
export function BoutonMusique({
  active,
  onBasculer,
}: Readonly<{ active: boolean; onBasculer: () => void }>) {
  return (
    <button
      type="button"
      className="btn-musique"
      aria-pressed={active}
      onClick={onBasculer}
      title={active ? "Couper la musique" : "Remettre la musique"}
    >
      <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none">
        <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
        {active ? (
          <path
            d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        ) : (
          <path
            d="M16 9l5 6M21 9l-5 6"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        )}
      </svg>
      <span className="sr-only">Musique d'ambiance</span>
    </button>
  );
}
