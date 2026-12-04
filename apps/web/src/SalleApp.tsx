import { useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
import { api, type SalleDetaillee } from "./api";
import { FichePanel } from "./components/FichePanel";
import { QuestionnairePanel } from "./components/QuestionnairePanel";
import { Logo, Picto } from "./components/Picto";
import { usePrefersReducedMotion } from "./components/hooks";
import { archivesZero } from "./logic/archives";
import { EroomMeter } from "./eroom/EroomMeter";
import { allerALaRotonde } from "./logic/navigation";
import { ROMAINS, soclesUtilises } from "./logic/salles";
import { DUREE_COULOIR, EVT_NAVIGUER, RoomScene } from "./scenes/RoomScene";

type Etat =
  { type: "chargement" } | { type: "introuvable" } | { type: "ok"; salle: SalleDetaillee };

function naviguer(delta: number) {
  window.dispatchEvent(new CustomEvent(EVT_NAVIGUER, { detail: delta }));
}

interface Props {
  /** Identifiant tiré de l'URL (/salle/<id>), null si l'URL ne désigne aucune salle. */
  idSalle: string | null;
}

/** Une salle du musée : la scène 3D, le carton d'entrée et le cartel de l'œuvre active. */
export function SalleApp({ idSalle }: Readonly<Props>) {
  const [etat, setEtat] = useState<Etat>(
    idSalle ? { type: "chargement" } : { type: "introuvable" },
  );
  const [actif, setActif] = useState(0);
  const [couloir, setCouloir] = useState(true);
  const [questionnaire, setQuestionnaire] = useState(false);
  const lienRetour = useRef<HTMLAnchorElement>(null);
  // Échap referme le questionnaire : le focus revient au lien qui l'a ouvert.
  const fermerQuestionnaire = useCallback(() => {
    setQuestionnaire(false);
    lienRetour.current?.focus();
  }, []);
  const animationsReduites = usePrefersReducedMotion();

  useEffect(() => {
    if (!idSalle) return;
    api
      .salle(idSalle)
      .then((salle) => {
        setEtat({ type: "ok", salle });
        document.title = `${salle.nom} · Machine à Souvenirs`;
      })
      .catch(() => setEtat({ type: "introuvable" }));
  }, [idSalle]);

  // le carton de salle s'efface quand on arrive au bout du couloir
  useEffect(() => {
    if (etat.type !== "ok") return;
    const id = window.setTimeout(
      () => setCouloir(false),
      animationsReduites ? 800 : DUREE_COULOIR * 1000 - 300,
    );
    return () => window.clearTimeout(id);
  }, [etat.type, animationsReduites]);

  if (etat.type === "chargement")
    return (
      <>
        <EroomMeter />
        <p className="sr-only">Chargement de la salle…</p>
      </>
    );

  if (etat.type === "introuvable") {
    return (
      <>
        <EroomMeter />
        <main className="page-vide">
          <h1>La bille est sortie du cylindre</h1>
          <p>Cette salle n'existe pas… ou plus.</p>
          <a className="btn btn--principal" href="/">
            Retour à la rotonde
          </a>
        </main>
      </>
    );
  }

  const { salle } = etat;
  // salle zéro : toujours 6 écrans d'archives (les emplacements vides affichent une archive manquante)
  const oeuvres =
    salle.id === "zero"
      ? archivesZero(salle.oeuvres)
      : salle.oeuvres.slice(0, soclesUtilises(salle.oeuvres.length));
  const oeuvre = oeuvres[actif];
  const romain = ROMAINS[salle.id] ?? "";

  // Sortie de salle (lien de retour ou bout du rail) : le questionnaire s'ouvre d'abord.
  // Un clic modifié sur le lien ouvre la rotonde normalement.
  const sortir = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    setQuestionnaire(true);
  };

  return (
    <div className={salle.secrete ? "salle salle--secrete" : "salle"}>
      <RoomScene
        salleId={salle.id}
        nomSalle={salle.nom}
        oeuvres={oeuvres}
        actif={actif}
        onActif={setActif}
        animationsReduites={animationsReduites}
      />

      <header className="barre barre--salle">
        <a ref={lienRetour} className="lien-retour" href="/" onClick={sortir}>
          ← La rotonde
        </a>
        <span className="barre__salle">
          <Picto salle={salle.id} taille={26} />
          Salle {romain} : {salle.nom}
        </span>
        <span className="marque marque--petite">
          <Logo taille={26} />
          <span className="marque__nom">Machine à Souvenirs</span>
        </span>
        <EroomMeter compact />
      </header>

      <div className={`carton ${couloir ? "" : "carton--parti"}`} aria-hidden={!couloir}>
        <Picto salle={salle.id} taille={44} className="carton__picto" />
        <p className="carton__num">{romain}</p>
        <h1 className="carton__nom">{salle.nom}</h1>
        <span className="carton__filet" />
        <p className="carton__intro">{salle.intro}</p>
      </div>

      {!couloir && oeuvre && (
        <FichePanel
          oeuvre={oeuvre}
          index={actif}
          total={oeuvres.length}
          salle={`Salle ${romain}`}
          onNaviguer={naviguer}
          onTerminer={() => setQuestionnaire(true)}
        />
      )}

      {questionnaire && (
        <QuestionnairePanel
          salleId={salle.id}
          onFermer={fermerQuestionnaire}
          onPartir={allerALaRotonde}
        />
      )}

      {!couloir && oeuvres.length > 1 && (
        <p className="aide-rail">
          <span className="aide-rail__points" aria-hidden="true">
            {oeuvres.map((o, i) => (
              <span key={o.id} className={i === actif ? "point point--actif" : "point"}></span>
            ))}
          </span>
          Molette ou flèches : {salle.id === "zero" ? "archive suivante" : "œuvre suivante"}
        </p>
      )}
    </div>
  );
}
