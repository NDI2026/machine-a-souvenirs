import type { Oeuvre } from "@mas/content";
import { estManquante } from "../logic/archives";
import { LIBELLES_STATUT } from "../logic/navigation";

interface Props {
  oeuvre: Oeuvre;
  index: number;
  total: number;
  /** « Salle II » : affiché dans le pied du cartel */
  salle: string;
  onNaviguer: (delta: number) => void;
}

/** Cartel-jeton d'une œuvre (charte) : en HTML, accessible et lisible par un lecteur d'écran. */
export function FichePanel({ oeuvre, index, total, salle, onNaviguer }: Props) {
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
        <button
          className="btn btn--principal"
          onClick={() => onNaviguer(1)}
          disabled={index >= total - 1}
        >
          Suivante →
        </button>
      </div>
    </article>
  );
}
