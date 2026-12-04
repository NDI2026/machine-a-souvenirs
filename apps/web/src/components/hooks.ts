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

/**
 * Vérifie (requête HEAD) qu'un fichier de public/ existe vraiment avant de le charger.
 * La page HTML de repli renvoyée pour un chemin inconnu ne compte pas.
 */
export function useFichierDisponible(url: string): boolean {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    let actif = true;
    fetch(url, { method: "HEAD" })
      .then((res) => {
        const type = res.headers.get("content-type") ?? "";
        if (actif) setOk(res.ok && !type.includes("text/html"));
      })
      .catch(() => actif && setOk(false));
    return () => {
      actif = false;
    };
  }, [url]);
  return ok;
}

/** Change le curseur de la page (survol d'objets 3D cliquables). */
export function curseur(main: boolean): void {
  document.body.style.cursor = main ? "pointer" : "auto";
}
