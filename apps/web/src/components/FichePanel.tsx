import type { Credit as CreditImage, OeuvrePublique } from "@mas/content";
import { estManquante } from "../logic/archives";
import { LIBELLES_STATUT } from "../logic/navigation";

interface Props {
  oeuvre: OeuvrePublique;
  index: number;
  total: number;
  /** « Salle II » : affiché dans le pied du cartel */
  salle: string;
  onNaviguer: (delta: number) => void;
  /** Dernière œuvre : « Quitter la salle » ouvre le questionnaire de sortie. */
  onTerminer?: () => void;
}

/** Cartel-jeton d'une œuvre (charte) : en HTML, accessible et lisible par un lecteur d'écran. */
export function FichePanel({ oeuvre, index, total, salle, onNaviguer, onTerminer }: Props) {
  const derniere = index >= total - 1;
  const annee = estManquante(oeuvre) ? "????" : String(oeuvre.annee);
  return (
    <article className="cartel cartel--oeuvre" aria-live="polite" aria-labelledby="fiche-titre">
      <div className="cartel__tete">
        <span className="cartel__annee">{annee}</span>
        <span className={`badge badge--${oeuvre.statut}`}>{LIBELLES_STATUT[oeuvre.statut]}</span>
      </div>
      <h2 id="fiche-titre" className="cartel__titre">
        {oeuvre.titre}
      </h2>
      <p className="cartel__auteurs">{oeuvre.auteurs}</p>
      <div className="cartel__corps">
        <p>{oeuvre.description}</p>
        <h3>Pourquoi c'est une réussite</h3>
        <p>{oeuvre.pourquoi}</p>
        {oeuvre.credit && <Credit credit={oeuvre.credit} />}
      </div>
      <p className="cartel__pied">
        <span>
          {salle} · N° {index + 1} / {total}
        </span>
        <span>Inv. MAS.{annee}</span>
      </p>
      <div className="cartel__nav">
        <button className="btn" onClick={() => onNaviguer(-1)} disabled={index === 0}>
          ← Précédente
        </button>
        {derniere && onTerminer ? (
          <button className="btn btn--principal" onClick={onTerminer}>
            Quitter la salle →
          </button>
        ) : (
          <button className="btn btn--principal" onClick={() => onNaviguer(1)} disabled={derniere}>
            Suivante →
          </button>
        )}
      </div>
    </article>
  );
}

/** « Tableau : Alain Stoll · CC BY-SA 2.0 », avec un lien vers la page d'origine de l'image. */
function Credit({ credit }: { credit: CreditImage }) {
  const texte = `${credit.auteur} · ${credit.licence}`;
  return (
    <p className="cartel__credit">
      Tableau :{" "}
      {credit.source ? (
        <a href={credit.source} target="_blank" rel="noreferrer">
          {texte}
        </a>
      ) : (
        texte
      )}
    </p>
  );
}
