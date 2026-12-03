import type { Oeuvre } from "@mas/content";
import { LIBELLES_STATUT } from "../logic/navigation";

interface Props {
  oeuvre: Oeuvre;
  index: number;
  total: number;
  onNaviguer: (delta: number) => void;
}

/** Fiche d'une œuvre, en HTML (accessible, sélectionnable, lisible par un lecteur d'écran). */
export function FichePanel({ oeuvre, index, total, onNaviguer }: Props) {
  return (
    <article className="fiche" aria-live="polite" aria-labelledby="fiche-titre">
      <p className="fiche__annee">{oeuvre.annee}</p>
      <span className={`badge badge--${oeuvre.statut}`}>{LIBELLES_STATUT[oeuvre.statut]}</span>
      <h2 id="fiche-titre" className="fiche__titre">
        {oeuvre.titre}
      </h2>
      <p className="fiche__auteurs">{oeuvre.auteurs}</p>
      <p className="fiche__resume">{oeuvre.resume}</p>
      <p>{oeuvre.description}</p>
      <h3>Pourquoi c'est une réussite</h3>
      <p className="fiche__pourquoi">{oeuvre.pourquoi}</p>
      <p className="fiche__nav">
        Œuvre {index + 1} / {total}
      </p>
      <div style={{ display: "flex", gap: "0.5rem" }}>
        <button className="btn" onClick={() => onNaviguer(-1)} disabled={index === 0}>
          ← Précédente
        </button>
        <button className="btn" onClick={() => onNaviguer(1)} disabled={index >= total - 1}>
          Suivante →
        </button>
      </div>
    </article>
  );
}
