import { useEffect, useState } from "react";

const REQUETE = "(prefers-reduced-motion: reduce)";

/** true si l'utilisateur a demandé moins d'animations (réglage système). */
export function usePrefersReducedMotion(): boolean {
  const [reduit, setReduit] = useState(() => window.matchMedia(REQUETE).matches);
  useEffect(() => {
    const mq = window.matchMedia(REQUETE);
    const maj = () => setReduit(mq.matches);
    mq.addEventListener("change", maj);
    return () => mq.removeEventListener("change", maj);
  }, []);
  return reduit;
}

/** Change le curseur de la page (survol d'objets 3D cliquables). */
export function curseur(main: boolean): void {
  document.body.style.cursor = main ? "pointer" : "auto";
}
