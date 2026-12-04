import { useCallback, useEffect, useRef, useState } from "react";
import { mesurerPage, type RessourceEroom } from "./measure";

interface EtatEroom {
  dernierPoids: number | null;
  poidsTotal: number;
  pages: number;
}

interface Props {
  compact?: boolean;
}

const ETAT_INITIAL: EtatEroom = { dernierPoids: null, poidsTotal: 0, pages: 0 };

function formater(octets: number): string {
  return octets < 1024
    ? `${octets} o`
    : `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(octets / 1024)} Ko`;
}

async function reponseJson<T>(reponse: Response): Promise<T> {
  if (!reponse.ok) throw new Error(`Le serveur EROOM répond ${reponse.status}.`);
  return (await reponse.json()) as T;
}

function DetailsRessources({ ressources }: Readonly<{ ressources: RessourceEroom[] }>) {
  return (
    <details>
      <summary>Ressources mesurées</summary>
      <div className="eroom-jauge__ressources">
        {ressources.length ? (
          <ul>
            {ressources.map((ressource, index) => (
              <li key={`${ressource.nom}-${index}`}>
                {ressource.nom} · {formater(ressource.octets)}
              </li>
            ))}
          </ul>
        ) : (
          <p>En attente des ressources de cette page.</p>
        )}
      </div>
    </details>
  );
}

export function EroomMeter({ compact = false }: Readonly<Props>) {
  const [etat, setEtat] = useState(ETAT_INITIAL);
  const [poidsPage, setPoidsPage] = useState(0);
  const [ressources, setRessources] = useState<RessourceEroom[]>([]);
  const [erreur, setErreur] = useState("");
  const poidsCourant = useRef(0);
  const dejaEnregistre = useRef(false);
  const pret = useRef<Promise<void>>(Promise.resolve());

  const actualiserPoids = useCallback(() => {
    const mesure = mesurerPage();
    poidsCourant.current = mesure.octets;
    setPoidsPage(mesure.octets);
    setRessources(mesure.ressources);
  }, []);

  const enregistrement = useRef<Promise<void> | null>(null);

  const envoyerMesure = useCallback(async () => {
    await pret.current;
    actualiserPoids();
    if (poidsCourant.current <= 0) {
      throw new Error("Le poids de cette page n'a pas pu être mesuré.");
    }
    const resultat = await reponseJson<EtatEroom>(
      await fetch("/api/eroom/mesure", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ poids: poidsCourant.current }),
        keepalive: true,
      }),
    );
    dejaEnregistre.current = true;
    setEtat(resultat);
    setErreur("");
  }, [actualiserPoids]);

  // appelée seulement par les écouteurs de production (voir l'effet ci-dessous).
  // Une seule mesure par page : un second clic attend la première au lieu d'en envoyer une autre.
  const enregistrerPage = useCallback((): Promise<void> => {
    if (import.meta.env.DEV || dejaEnregistre.current) return Promise.resolve();
    enregistrement.current ??= envoyerMesure().catch((cause: unknown) => {
      enregistrement.current = null;
      throw cause;
    });
    return enregistrement.current;
  }, [envoyerMesure]);

  useEffect(() => {
    let actif = true;
    const frame = window.requestAnimationFrame(actualiserPoids);
    const observer =
      typeof PerformanceObserver === "undefined" ? null : new PerformanceObserver(actualiserPoids);
    observer?.observe({ type: "resource", buffered: true });

    if (import.meta.env.DEV) {
      return () => {
        actif = false;
        window.cancelAnimationFrame(frame);
        observer?.disconnect();
      };
    }

    const initialiser = async () => {
      let reponse = await fetch("/api/eroom");
      if (reponse.status === 401) {
        reponse = await fetch("/api/session", { method: "POST" });
        await reponseJson<{ active: boolean }>(reponse);
        reponse = await fetch("/api/eroom");
      }
      const resultat = await reponseJson<EtatEroom>(reponse);
      if (actif) setEtat(resultat);
    };

    pret.current = initialiser().catch((cause: unknown) => {
      if (actif) {
        setErreur(cause instanceof Error ? cause.message : "La mesure EROOM est indisponible.");
      }
      throw cause;
    });
    void pret.current.catch(() => undefined);

    const suivreErreur = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      setErreur(detail || "La navigation n'a pas pu enregistrer la mesure EROOM.");
    };
    const suivreNavigation = (event: Event) => {
      const url = (event as CustomEvent<string>).detail;
      if (typeof url !== "string") return;
      void enregistrerPage()
        .then(() => window.location.assign(url))
        .catch(() => undefined);
    };
    const suivreLien = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        !(event.target instanceof Element)
      )
        return;
      const lien = event.target.closest<HTMLAnchorElement>("a[href]");
      if (!lien || lien.target || lien.hasAttribute("download")) return;
      const url = new URL(lien.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      event.preventDefault();
      void enregistrerPage()
        .then(() => window.location.assign(url.href))
        .catch(() => undefined);
    };
    const mesurerAvantSortie = () => {
      if (dejaEnregistre.current || enregistrement.current || poidsCourant.current <= 0) return;
      const blob = new Blob([JSON.stringify({ poids: poidsCourant.current })], {
        type: "application/json",
      });
      navigator.sendBeacon?.("/api/eroom/mesure", blob);
    };

    window.addEventListener("mas:eroom-erreur", suivreErreur);
    window.addEventListener("mas:eroom-navigation", suivreNavigation);
    document.addEventListener("click", suivreLien);
    window.addEventListener("pagehide", mesurerAvantSortie);
    return () => {
      actif = false;
      window.cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener("mas:eroom-erreur", suivreErreur);
      window.removeEventListener("mas:eroom-navigation", suivreNavigation);
      document.removeEventListener("click", suivreLien);
      window.removeEventListener("pagehide", mesurerAvantSortie);
    };
  }, [actualiserPoids, enregistrerPage]);

  const cumul = etat.poidsTotal + poidsPage;
  const palier = document.documentElement.dataset.eroomPalier ?? "T0";

  if (import.meta.env.DEV) {
    if (compact) {
      return (
        <aside className="eroom-jauge eroom-jauge--compact" aria-label="Mesure EROOM">
          <p className="eroom-jauge__titre">EROOM · DEV</p>
          <p>
            Page : <strong>{poidsPage > 0 ? formater(poidsPage) : "mesure en cours"}</strong>
          </p>
          <DetailsRessources ressources={ressources} />
        </aside>
      );
    }

    return (
      <aside className="eroom-jauge" aria-label="Mesure EROOM">
        <p className="eroom-jauge__titre">EROOM · diagnostic local (DEV)</p>
        <p>
          Cette page : <strong>{poidsPage > 0 ? formater(poidsPage) : "mesure en cours"}</strong>
        </p>
        <p>
          Mesure indicative des ressources Vite; elle ne compte pas pour les paliers de production.
        </p>
        <DetailsRessources ressources={ressources} />
      </aside>
    );
  }

  if (compact) {
    return (
      <aside className="eroom-jauge eroom-jauge--compact" aria-label="Mesure EROOM">
        <p className="eroom-jauge__titre">Mémoire · {palier}</p>
        <p>
          Page : <strong>{poidsPage > 0 ? formater(poidsPage) : "mesure en cours"}</strong> ·
          Session : <strong>{formater(cumul)}</strong> · {etat.pages + 1} page
          {etat.pages === 0 ? "" : "s"}
        </p>
        {erreur && (
          <p className="eroom-jauge__erreur" role="status">
            {erreur}
          </p>
        )}
        <DetailsRessources ressources={ressources} />
      </aside>
    );
  }

  return (
    <aside className="eroom-jauge" aria-label="Mesure EROOM">
      <p className="eroom-jauge__titre">Mémoire · {palier}</p>
      <p>
        Cette page : <strong>{poidsPage > 0 ? formater(poidsPage) : "mesure en cours"}</strong>
      </p>
      <p>
        Session : <strong>{formater(cumul)}</strong> · {etat.pages + 1} page
        {etat.pages === 0 ? "" : "s"}
      </p>
      {erreur && (
        <p className="eroom-jauge__erreur" role="status">
          {erreur}
        </p>
      )}
      <DetailsRessources ressources={ressources} />
    </aside>
  );
}

export function naviguerAvecEroom(url: string): void {
  if (import.meta.env.DEV) {
    window.location.assign(url);
    return;
  }
  window.dispatchEvent(new CustomEvent("mas:eroom-navigation", { detail: url }));
}
