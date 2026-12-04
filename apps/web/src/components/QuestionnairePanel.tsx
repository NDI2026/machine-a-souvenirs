import { useEffect, useRef, useState, type FormEvent } from "react";
import { api, type QuestionPosee, type ResultatQuestion } from "../api";

type Etat =
  | { type: "chargement" }
  | { type: "questions"; questions: QuestionPosee[]; erreur?: boolean }
  | { type: "verification"; questions: QuestionPosee[] }
  | { type: "resultats"; questions: QuestionPosee[]; resultats: ResultatQuestion[] };

interface Props {
  salleId: string;
  /** Échap : on referme le questionnaire et on reste dans la salle. */
  onFermer: () => void;
  /** Départ vers la rotonde (salle sans questions, ou questions introuvables). */
  onPartir: () => void;
}

/**
 * Questionnaire de sortie de salle : 3 questions ouvertes, réponses libres vérifiées par l'IA
 * côté serveur. Jamais bloquant : « Passer » mène à la rotonde sans répondre.
 */
export function QuestionnairePanel({ salleId, onFermer, onPartir }: Readonly<Props>) {
  const [etat, setEtat] = useState<Etat>({ type: "chargement" });
  const [reponses, setReponses] = useState<Record<string, string>>({});
  const titre = useRef<HTMLHeadingElement>(null);
  const premierChamp = useRef<HTMLInputElement>(null);
  const fenetre = useRef<HTMLElement>(null);

  useEffect(() => {
    let actif = true;
    api
      .questionnaire(salleId)
      .then(({ questions }) => {
        if (!actif) return;
        if (questions.length === 0) onPartir();
        else setEtat({ type: "questions", questions });
      })
      .catch(() => {
        if (actif) onPartir();
      });
    return () => {
      actif = false;
    };
  }, [salleId, onPartir]);

  // Le focus suit l'étape : premier champ pour répondre, titre pour lire les résultats.
  useEffect(() => {
    if (etat.type === "questions") premierChamp.current?.focus();
    else titre.current?.focus();
  }, [etat.type]);

  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      if (e.key === "Escape") onFermer();
      if (e.key === "Tab" && fenetre.current) garderLeFocus(e, fenetre.current);
    };
    window.addEventListener("keydown", touche);
    return () => window.removeEventListener("keydown", touche);
  }, [onFermer]);

  const valider = (e: FormEvent) => {
    e.preventDefault();
    if (etat.type !== "questions") return;
    const { questions } = etat;
    setEtat({ type: "verification", questions });
    api
      .verifierQuestionnaire(
        salleId,
        questions.map((q) => ({ id: q.id, texte: reponses[q.id] ?? "" })),
      )
      .then(({ resultats }) => setEtat({ type: "resultats", questions, resultats }))
      // Échec (limite de débit, IA indisponible…) : les réponses restent, on peut réessayer.
      .catch(() => setEtat({ type: "questions", questions, erreur: true }));
  };

  const enCours = etat.type === "chargement" || etat.type === "verification";

  return (
    <div className="questionnaire-fond">
      <section
        ref={fenetre}
        className="cartel questionnaire"
        role="dialog"
        aria-modal="true"
        aria-labelledby="questionnaire-titre"
        aria-busy={enCours}
      >
        <p className="cartel__surtitre">Avant de quitter la salle</p>
        <h2 id="questionnaire-titre" ref={titre} tabIndex={-1} className="cartel__titre">
          {TITRES[etat.type]}
        </h2>

        {(etat.type === "questions" || etat.type === "verification") && (
          <form className="questionnaire__corps" onSubmit={valider}>
            <p className="questionnaire__aide">
              Répondez librement, en quelques mots. Vos réponses seront vérifiées par une IA.
            </p>
            {etat.questions.map((q, i) => (
              <label key={q.id} className="questionnaire__question">
                <span className="questionnaire__oeuvre">{q.oeuvre.titre}</span>
                <span className="questionnaire__intitule">{q.question}</span>
                <input
                  ref={i === 0 ? premierChamp : undefined}
                  type="text"
                  maxLength={300}
                  autoComplete="off"
                  value={reponses[q.id] ?? ""}
                  disabled={etat.type === "verification"}
                  onChange={(e) => setReponses((r) => ({ ...r, [q.id]: e.target.value }))}
                />
              </label>
            ))}
            {etat.type === "questions" && etat.erreur && (
              <p className="questionnaire__erreur" role="alert">
                La vérification n'a pas abouti. Réessayez dans un instant, ou passez.
              </p>
            )}
            <div className="cartel__nav">
              <button className="btn btn--principal" type="submit" disabled={enCours}>
                {etat.type === "verification" ? "Vérification…" : "Valider"}
              </button>
              <a className="btn" href="/">
                Passer
              </a>
            </div>
          </form>
        )}

        {etat.type === "resultats" && (
          <Resultats questions={etat.questions} resultats={etat.resultats} reponses={reponses} />
        )}

        {etat.type === "resultats" && (
          <div className="cartel__nav">
            <a className="btn btn--principal" href="/">
              Continuer vers la rotonde
            </a>
          </div>
        )}
      </section>
    </div>
  );
}

const FOCALISABLES = "a[href], button:not([disabled]), input:not([disabled])";

/** Fenêtre modale : Tab et Maj+Tab tournent entre ses éléments, sans jamais en sortir. */
function garderLeFocus(e: KeyboardEvent, fenetre: HTMLElement) {
  const cibles = [...fenetre.querySelectorAll<HTMLElement>(FOCALISABLES)];
  const premiere = cibles[0];
  const derniere = cibles.at(-1);
  const dedans = fenetre.contains(document.activeElement);
  let suivante: HTMLElement | undefined;
  if (e.shiftKey && (!dedans || document.activeElement === premiere)) suivante = derniere;
  else if (!e.shiftKey && (!dedans || document.activeElement === derniere)) suivante = premiere;
  else if (cibles.length > 0) return;
  e.preventDefault();
  suivante?.focus();
}

const TITRES: Record<Etat["type"], string> = {
  chargement: "Préparation des questions…",
  questions: "Qu'avez-vous retenu ?",
  verification: "Qu'avez-vous retenu ?",
  resultats: "Résultats",
};

function Resultats({
  questions,
  resultats,
  reponses,
}: {
  questions: QuestionPosee[];
  resultats: ResultatQuestion[];
  reponses: Record<string, string>;
}) {
  const parId = new Map(resultats.map((r) => [r.id, r]));
  const justes = resultats.filter((r) => r.juste).length;
  return (
    <div className="questionnaire__corps" aria-live="polite">
      <p className="questionnaire__score">
        {justes} / {resultats.length} {justes > 1 ? "bonnes réponses" : "bonne réponse"}
      </p>
      <ul className="questionnaire__resultats">
        {questions.map((q) => {
          const r = parId.get(q.id);
          if (!r) return null;
          const texte = reponses[q.id]?.trim();
          return (
            <li key={q.id} className={r.juste ? "resultat resultat--juste" : "resultat"}>
              <p className="questionnaire__intitule">{q.question}</p>
              <p>Votre réponse : {texte || "(aucune)"}</p>
              <p className="resultat__verdict">{r.juste ? "✓ Vrai" : "✗ Faux"}</p>
              {!r.juste && r.bonneReponse && (
                <p className="resultat__bonne">La bonne réponse était : {r.bonneReponse}</p>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
