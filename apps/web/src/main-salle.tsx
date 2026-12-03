import { StrictMode, useEffect, useState, type CSSProperties } from "react";
import { createRoot } from "react-dom/client";
import { api, type SalleDetaillee } from "./api";
import { FichePanel } from "./components/FichePanel";
import { usePrefersReducedMotion } from "./components/hooks";
import { salleIdDepuisChemin } from "./logic/navigation";
import { EVT_NAVIGUER, RoomScene } from "./scenes/RoomScene";
import "./theme/tokens.css";

type Etat =
  { type: "chargement" } | { type: "introuvable" } | { type: "ok"; salle: SalleDetaillee };

function naviguer(delta: number) {
  window.dispatchEvent(new CustomEvent(EVT_NAVIGUER, { detail: delta }));
}

const ID_SALLE = salleIdDepuisChemin(window.location.pathname);

function SalleApp() {
  const [etat, setEtat] = useState<Etat>(
    ID_SALLE ? { type: "chargement" } : { type: "introuvable" },
  );
  const [actif, setActif] = useState(0);
  const animationsReduites = usePrefersReducedMotion();

  useEffect(() => {
    if (!ID_SALLE) return;
    api
      .salle(ID_SALLE)
      .then((salle) => {
        setEtat({ type: "ok", salle });
        document.title = `${salle.nom} · Machine à Souvenirs`;
      })
      .catch(() => setEtat({ type: "introuvable" }));
  }, []);

  if (etat.type === "chargement") return <p className="sr-only">Chargement de la salle…</p>;

  if (etat.type === "introuvable") {
    return (
      <main style={{ padding: "3rem", textAlign: "center" }}>
        <h1>La bille est sortie du cylindre</h1>
        <p>Cette salle n'existe pas… ou plus.</p>
        <a className="btn" href="/">
          Retour à la rotonde
        </a>
      </main>
    );
  }

  const { salle } = etat;
  const oeuvre = salle.oeuvres[actif];
  const style = { "--couleur-salle": salle.couleur } as CSSProperties;

  return (
    <div style={style}>
      <RoomScene
        oeuvres={salle.oeuvres}
        couleur={salle.couleur}
        actif={actif}
        onActif={setActif}
        animationsReduites={animationsReduites}
      />

      <header className="barre">
        <a className="btn" href="/">
          ← Rotonde
        </a>
        <span className="barre__titre">Machine à Souvenirs</span>
      </header>

      <section className="salle-entete" aria-labelledby="salle-nom">
        <h1 id="salle-nom" className="salle-entete__nom">
          {salle.nom}
        </h1>
        <p className="salle-entete__intro">{salle.intro}</p>
        <p className="aide-scroll">Molette ou flèches du clavier pour parcourir les œuvres.</p>
      </section>

      {oeuvre && (
        <FichePanel
          oeuvre={oeuvre}
          index={actif}
          total={salle.oeuvres.length}
          onNaviguer={naviguer}
        />
      )}
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <SalleApp />
  </StrictMode>,
);
