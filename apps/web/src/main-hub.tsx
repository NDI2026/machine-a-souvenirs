import { StrictMode, useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import type { Salle } from "@mas/content";
import { api } from "./api";
import { Intro } from "./components/Intro";
import { usePrefersReducedMotion } from "./components/hooks";
import { urlSalle } from "./logic/navigation";
import { HubCanvas } from "./scenes/Hub";
import { Portes3D, PortesOverlay } from "./scenes/Doors";
import { Roulette, type Lancer } from "./scenes/Roulette";
import "./theme/tokens.css";

const CLE_PSEUDO = "mas:pseudo";
const DELAI_AVANT_SALLE_MS = 1400;

function HubApp() {
  // ?intro=non permet d'arriver directement dans la rotonde (liens directs, démo)
  const [pseudo, setPseudo] = useState<string | null>(
    () =>
      sessionStorage.getItem(CLE_PSEUDO) ??
      (new URLSearchParams(window.location.search).get("intro") === "non" ? "Visiteur" : null),
  );
  const [salles, setSalles] = useState<Salle[]>([]);
  const [lancer, setLancer] = useState<Lancer | null>(null);
  const [resultat, setResultat] = useState<{ salle: string; nom: string } | null>(null);
  const [annonce, setAnnonce] = useState("");
  const [enCours, setEnCours] = useState(false);
  const compteur = useRef(0);
  const animationsReduites = usePrefersReducedMotion();

  useEffect(() => {
    api
      .salles()
      .then(setSalles)
      .catch(() => setAnnonce("Impossible de charger les salles. Le serveur est-il lancé ?"));
  }, []);

  const allerDans = useCallback((id: string, delai = 0) => {
    window.setTimeout(() => window.location.assign(urlSalle(id)), delai);
  }, []);

  async function faireVosJeux() {
    setEnCours(true);
    setAnnonce("Les jeux sont faits… rien ne va plus !");
    try {
      const res = await api.roulette();
      setResultat({ salle: res.salle, nom: res.nom });
      if (animationsReduites) {
        setAnnonce(`La bille s'arrête sur : ${res.nom}`);
        allerDans(res.salle, DELAI_AVANT_SALLE_MS);
      } else {
        compteur.current += 1;
        setLancer({ index: res.case, id: compteur.current });
      }
    } catch {
      setAnnonce("La roulette est coincée… réessayez.");
      setEnCours(false);
    }
  }

  const surArret = useCallback(() => {
    if (!resultat) return;
    setAnnonce(`La bille s'arrête sur : ${resultat.nom}`);
    allerDans(resultat.salle, DELAI_AVANT_SALLE_MS);
  }, [resultat, allerDans]);

  const choisirPorte = useCallback((salle: Salle) => allerDans(salle.id), [allerDans]);

  return (
    <>
      <HubCanvas>
        <Roulette salles={salles} lancer={lancer} onArret={surArret} />
        <Portes3D salles={salles} onChoisir={choisirPorte} />
      </HubCanvas>

      <header className="barre">
        <h1 className="barre__titre">Machine à Souvenirs</h1>
        {pseudo && <span className="barre__pseudo">Visiteur : {pseudo}</span>}
      </header>

      <PortesOverlay salles={salles} onChoisir={choisirPorte} />

      <div className="hub-actions">
        <p className="hub-annonce" aria-live="assertive">
          {annonce}
        </p>
        <button
          className="btn btn--jeu"
          onClick={faireVosJeux}
          disabled={enCours || !salles.length}
        >
          🎲 Faites vos jeux
        </button>
      </div>

      {!pseudo && (
        <Intro
          onEntrer={(p) => {
            sessionStorage.setItem(CLE_PSEUDO, p);
            setPseudo(p);
          }}
        />
      )}
    </>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <HubApp />
  </StrictMode>,
);
