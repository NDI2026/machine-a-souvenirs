import { useCallback, useEffect, useRef, useState } from "react";
import type { Salle } from "@mas/content";
import { probabilite } from "@mas/core/roulette";
import { api } from "./api";
import { Intro, REPLIQUES_INTRO } from "./components/Intro";
import { BoutonMusique, useMusiqueAmbiance } from "./components/Musique";
import { Logo, Picto } from "./components/Picto";
import { usePrefersReducedMotion } from "./components/hooks";
import { EroomMeter, naviguerAvecEroom } from "./eroom/EroomMeter";
import { urlSalle } from "./logic/navigation";
import { ROMAINS } from "./logic/salles";
import { SON_LANCER, SON_ROULETTE, arreterSon, jouerSon } from "./logic/sons";
import { HubCanvas, type EtapeIntro, type Lancer } from "./scenes/Hub";

/** Marqueur de session : l'écran d'arrivée a déjà été passé (valeur constante, aucune donnée du visiteur). */
const CLE_ENTREE = "mas:entree";
/** Temps laissé pour admirer la porte désignée avant d'y entrer. */
const DELAI_AVANT_SALLE_MS = 3200;

function dejaEntre(): boolean {
  try {
    return sessionStorage.getItem(CLE_ENTREE) === "1";
  } catch {
    // Stockage bloqué par le navigateur : on remontre simplement l'écran d'arrivée.
    return false;
  }
}

function memoriserEntree(): void {
  try {
    sessionStorage.setItem(CLE_ENTREE, "1");
  } catch {
    // Stockage bloqué : la visite continue, l'intro reviendra au prochain chargement.
  }
}

/** Aléa d'animation (n'influence pas le résultat, tiré par le serveur). */
const alea = () => crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32;

interface Tirage {
  salle: string;
  nom: string;
}

const allerA = (url: string) => naviguerAvecEroom(url);

interface Props {
  /** Change de page (injectable pour les tests) : par défaut, location.assign. */
  naviguer?: (url: string) => void;
}

/** La rotonde : l'intro où Fortuna accueille le visiteur, puis la roue et les portes (scène 3D : HubCanvas). */
export function HubApp({ naviguer = allerA }: Readonly<Props>) {
  // ?intro=non permet d'arriver directement dans la rotonde (liens directs, démo)
  const [intro, setIntro] = useState<EtapeIntro | null>(() =>
    dejaEntre() || new URLSearchParams(window.location.search).get("intro") === "non"
      ? null
      : "arrivee",
  );
  const [ligne, setLigne] = useState(0);
  const [salles, setSalles] = useState<Salle[]>([]);
  const [lancer, setLancer] = useState<Lancer | null>(null);
  const [tirage, setTirage] = useState<Tirage | null>(null);
  const [designee, setDesignee] = useState<string | null>(null);
  const [annonce, setAnnonce] = useState("");
  const [enCours, setEnCours] = useState(false);
  const enAttente = useRef<Tirage | null>(null);
  const minuteur = useRef<number | undefined>(undefined);
  const compteur = useRef(0);
  const animationsReduites = usePrefersReducedMotion();
  const musique = useMusiqueAmbiance();

  useEffect(() => {
    api
      .salles()
      .then(setSalles)
      .catch(() => setAnnonce("Impossible de charger les salles. Le serveur est-il lancé ?"));
    return () => window.clearTimeout(minuteur.current);
  }, []);

  const allerDans = useCallback(
    (id: string, delai = 0) => {
      window.clearTimeout(minuteur.current);
      minuteur.current = window.setTimeout(() => naviguer(urlSalle(id)), delai);
    },
    [naviguer],
  );

  const revelerTirage = useCallback(
    (t: Tirage) => {
      setTirage(t);
      setDesignee(t.salle);
      setAnnonce(`La bille s'arrête : ${t.nom}.`);
      allerDans(t.salle, DELAI_AVANT_SALLE_MS);
    },
    [allerDans],
  );

  async function lancerLaRoue() {
    setEnCours(true);
    setTirage(null);
    setDesignee(null);
    setAnnonce("Rien ne va plus…");
    // Avant le await : la lecture doit suivre directement le clic du visiteur.
    jouerSon(SON_LANCER);
    // Sans animation, la roue ne tourne pas : pas de bruit de rotation.
    if (!animationsReduites) jouerSon(SON_ROULETTE);
    try {
      const res = await api.roulette();
      const t = { salle: res.salle, nom: res.nom };
      if (animationsReduites) {
        revelerTirage(t);
      } else {
        enAttente.current = t;
        compteur.current += 1;
        setLancer({ index: res.case, id: compteur.current, alea: alea() });
      }
    } catch {
      arreterSon(SON_ROULETTE);
      setAnnonce("La roue est coincée… réessayez.");
      setEnCours(false);
    }
  }

  const surArret = useCallback(() => {
    arreterSon(SON_ROULETTE);
    if (enAttente.current) revelerTirage(enAttente.current);
  }, [revelerTirage]);

  const choisirPorte = useCallback(
    (id: string) => {
      if (enCours) return;
      if (id === "zero") {
        setAnnonce("Cette porte est verrouillée. Seul le zéro l'ouvre…");
        return;
      }
      setDesignee(id);
      allerDans(id, animationsReduites ? 0 : 900);
    },
    [allerDans, enCours, animationsReduites],
  );

  const publiques = salles.filter((s) => !s.secrete);

  const finirIntro = useCallback(() => {
    memoriserEntree();
    setIntro(null);
    // session anonyme (cookie) ouverte à l'entrée dans le casino ; la visite continue sans elle
    api.session().catch(() => undefined);
  }, []);
  const surIntro = useCallback(
    (fin: EtapeIntro) => {
      if (fin === "arrivee") setIntro("accueil");
      if (fin === "sortie") finirIntro();
    },
    [finirIntro],
  );
  const repliqueSuivante = useCallback(() => {
    if (ligne < REPLIQUES_INTRO.length - 1) setLigne(ligne + 1);
    else setIntro("sortie");
  }, [ligne]);

  return (
    <>
      <HubCanvas
        lancer={lancer}
        designee={designee}
        animationsReduites={animationsReduites}
        onArret={surArret}
        onPorte={choisirPorte}
        intro={intro}
        ligne={ligne}
        onIntro={surIntro}
      />

      <BoutonMusique active={musique.active} onBasculer={musique.basculer} />

      {intro ? (
        <Intro
          etape={intro}
          ligne={ligne}
          animationsReduites={animationsReduites}
          onSuivant={repliqueSuivante}
          onPasser={finirIntro}
        />
      ) : (
        <div className="apparition">
          <header className="barre">
            <span className="marque">
              <Logo />
              <span className="marque__nom">Machine à Souvenirs</span>
            </span>
          </header>
          <EroomMeter />

          <main className="hub-ui">
            <div className="hub-jeu">
              <p className="hub-annonce" aria-live="assertive">
                {annonce}
              </p>
              <button
                className="btn btn--principal"
                onClick={lancerLaRoue}
                disabled={enCours || !salles.length}
              >
                Lancer la roue
              </button>
              <p className="mention">
                Faites vos jeux, connaissez vos limites. Ici, on ne gagne que des souvenirs.
              </p>
            </div>

            {tirage && (
              <article className="cartel cartel--tirage" aria-labelledby="tirage-titre">
                <p className="cartel__surtitre">Tirage</p>
                <h2 id="tirage-titre" className="cartel__titre">
                  <Picto salle={tirage.salle} taille={28} /> La bille s'arrête sur {tirage.nom}
                </h2>
                <p className="cartel__texte">
                  {tirage.salle === "zero"
                    ? "Le zéro. Une porte que personne n'avait remarquée s'entrouvre…"
                    : `La lumière désigne la porte ${ROMAINS[tirage.salle]}. Bonne visite.`}
                </p>
                <p className="cartel__pied">
                  <span>Salle {ROMAINS[tirage.salle]}</span>
                  <span>Chance : {Math.round(probabilite(tirage.salle) * 37)} / 37</span>
                </p>
                <a className="btn btn--principal" href={urlSalle(tirage.salle)}>
                  Entrer maintenant
                </a>
              </article>
            )}

            <nav className="portes" aria-label="Pousser directement une porte">
              <p className="portes__titre">Ou poussez une porte</p>
              <ul>
                {publiques.map((salle) => (
                  <li key={salle.id}>
                    <button
                      className={`porte-btn ${designee === salle.id ? "porte-btn--active" : ""}`}
                      onClick={() => choisirPorte(salle.id)}
                      disabled={enCours}
                    >
                      <Picto salle={salle.id} taille={22} />
                      <span className="porte-btn__num">{ROMAINS[salle.id]}</span>
                      <span>{salle.nom}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </nav>
          </main>
        </div>
      )}
    </>
  );
}
