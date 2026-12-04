import { useEffect, useId, useState, type FormEvent } from "react";
import { REPONSE_MAX } from "@mas/core/fortuna/reponse";
import {
  api,
  type Niveau,
  type QuestionDeRetour,
  type ResultatReponse,
  type Verdict,
} from "../api";
import { urlSalle } from "../logic/navigation";
import "./FortunaPanel.css";

/** Libellé et icône de chaque verdict : jamais la couleur seule. */
export const LIBELLES_VERDICT: Record<Niveau, { icone: string; texte: string }> = {
  juste: { icone: "✔", texte: "Juste" },
  partiel: { icone: "◐", texte: "En partie" },
  a_revoir: { icone: "↻", texte: "À revoir" },
};

const MESSAGES = {
  vide: "Écrivez au moins un mot : Fortuna attend votre réponse.",
  tropLongue: `Votre réponse dépasse ${REPONSE_MAX} caractères : raccourcissez-la un peu.`,
  pause:
    "Fortuna reprend son souffle. Réessayez dans une minute ; en attendant, la roue est à vous.",
  panne:
    "Fortuna n'a pas pu vous répondre. Votre texte est gardé : réessayez, ou continuez la visite.",
  close: "Cette question n'est plus en jeu. Lancez la roue pour une nouvelle visite.",
};

/** Lien vers l'œuvre à revoir : la salle s'ouvre directement sur elle. */
export const urlOeuvre = (salleId: string, oeuvreId: string) =>
  `${urlSalle(salleId)}?oeuvre=${encodeURIComponent(oeuvreId)}`;

type Etat =
  | { type: "saisie" }
  | { type: "envoi" }
  | { type: "verdict"; verdict: Verdict }
  | { type: "message"; texte: string };

const longueur = (texte: string) => [...texte].length;

/**
 * Au retour au hall : demande au serveur la question de retour sur la salle quittée.
 * Ne bloque jamais la visite : en cas d'erreur, pas de question.
 */
export function useQuestionDeRetour(sortie: typeof api.sortie = api.sortie) {
  const [question, setQuestion] = useState<QuestionDeRetour | null>(null);
  useEffect(() => {
    let actif = true;
    sortie()
      .then((q) => actif && setQuestion(q))
      .catch(() => undefined);
    return () => {
      actif = false;
    };
  }, [sortie]);
  return question;
}

function ListePoints({ titre, points }: Readonly<{ titre: string; points: string[] }>) {
  if (points.length === 0) return null;
  return (
    <>
      <h3 className="fortuna__sous-titre">{titre}</h3>
      <ul className="fortuna__points">
        {points.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
    </>
  );
}

function AffichageVerdict({
  verdict,
  question,
}: Readonly<{ verdict: Verdict; question: QuestionDeRetour }>) {
  const libelle = LIBELLES_VERDICT[verdict.verdict];
  const oeuvre = verdict.oeuvre_a_revoir;
  const titre = question.oeuvres.find((o) => o.id === oeuvre)?.titre;
  return (
    <div className={`fortuna__verdict fortuna__verdict--${verdict.verdict}`}>
      <p className="fortuna__niveau">
        <span aria-hidden="true">{libelle.icone}</span> {libelle.texte}
      </p>
      {/* Texte de l'IA : toujours rendu comme du texte (échappé par React), jamais comme du HTML */}
      <p className="fortuna__feedback">{verdict.feedback}</p>
      <ListePoints titre="Ce que vous avez retenu" points={verdict.points_couverts} />
      <ListePoints titre="Ce qui manquait" points={verdict.points_manquants} />
      {oeuvre && (
        <a className="fortuna__lien" href={urlOeuvre(question.salleId, oeuvre)}>
          Revoir l'œuvre{titre ? ` « ${titre} »` : ""} →
        </a>
      )}
      {verdict.source === "local" && (
        <p className="fortuna__note">
          Fortuna répond sans IA pour le moment : correction simplifiée.
        </p>
      )}
    </div>
  );
}

interface Props {
  question: QuestionDeRetour;
  /** Envoi de la réponse (injectable pour les tests). */
  repondre?: (texte: string) => Promise<ResultatReponse>;
}

/**
 * La question de retour de Fortuna, au hall. Non bloquante (la roue reste disponible),
 * répétable sans pénalité ni compteur d'échecs, et la saisie n'est jamais perdue.
 */
export function FortunaPanel({ question, repondre = api.repondre }: Readonly<Props>) {
  const id = useId();
  const [texte, setTexte] = useState("");
  const [etat, setEtat] = useState<Etat>({ type: "saisie" });
  const n = longueur(texte);
  const trop = n > REPONSE_MAX;
  const envoi = etat.type === "envoi";
  const dejaRepondu = etat.type === "verdict";

  async function envoyer(e: FormEvent) {
    e.preventDefault();
    // Refus avant tout envoi, sans effacer ce qui a été tapé
    if (texte.trim() === "" || trop) {
      setEtat({ type: "message", texte: trop ? MESSAGES.tropLongue : MESSAGES.vide });
      return;
    }
    setEtat({ type: "envoi" });
    try {
      const r = await repondre(texte);
      if (r.type === "verdict") setEtat({ type: "verdict", verdict: r.verdict });
      else if (r.type === "refus") setEtat({ type: "message", texte: r.message });
      else if (r.type === "pause") setEtat({ type: "message", texte: MESSAGES.pause });
      else setEtat({ type: "message", texte: MESSAGES.close });
    } catch {
      setEtat({ type: "message", texte: MESSAGES.panne });
    }
  }

  return (
    <section className="cartel cartel--fortuna" aria-labelledby={`${id}-titre`}>
      <p className="cartel__surtitre">Fortuna · retour de la salle {question.nomSalle}</p>
      <h2 id={`${id}-titre`} className="fortuna__question">
        {question.question}
      </h2>
      <p className="fortuna__aide">
        Répondez avec vos mots, les fautes ne comptent pas. Ou relancez la roue : rien ne vous
        oblige à répondre.
      </p>

      <form className="fortuna__form" onSubmit={envoyer} noValidate>
        <label htmlFor={`${id}-reponse`} className="fortuna__label">
          Votre réponse
        </label>
        <textarea
          id={`${id}-reponse`}
          className="fortuna__saisie"
          rows={3}
          value={texte}
          onChange={(e) => setTexte(e.target.value)}
          aria-describedby={`${id}-compteur`}
          aria-invalid={trop}
        />
        <p
          id={`${id}-compteur`}
          className={trop ? "fortuna__compteur fortuna__compteur--trop" : "fortuna__compteur"}
        >
          {n} / {REPONSE_MAX} caractères
        </p>
        <button type="submit" className="btn btn--principal" disabled={envoi}>
          {dejaRepondu ? "Réessayer" : "Envoyer à Fortuna"}
        </button>
      </form>

      <div className="fortuna__retour" aria-live="polite" aria-busy={envoi}>
        {envoi && <p className="fortuna__attente">Fortuna réfléchit…</p>}
        {etat.type === "message" && <p className="fortuna__message">{etat.texte}</p>}
        {etat.type === "verdict" && <AffichageVerdict verdict={etat.verdict} question={question} />}
      </div>
    </section>
  );
}
