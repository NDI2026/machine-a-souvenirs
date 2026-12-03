import { useEffect, useRef, useState, type FormEvent } from "react";
import { api } from "../api";
import { pseudoValide } from "../logic/navigation";

interface Props {
  onEntrer: (pseudo: string) => void;
}

/** Écran d'arrivée : le retour de 2046. */
export function Intro({ onEntrer }: Props) {
  const [pseudo, setPseudo] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const champ = useRef<HTMLInputElement>(null);

  useEffect(() => champ.current?.focus(), []);

  async function entrer(avecPseudo: boolean) {
    if (avecPseudo && pseudo.trim() && !pseudoValide(pseudo)) {
      setErreur("Lettres, chiffres, espaces, _ et - uniquement (24 caractères max).");
      return;
    }
    setEnvoi(true);
    try {
      const session = await api.session(avecPseudo && pseudo.trim() ? pseudo.trim() : undefined);
      onEntrer(session.pseudo);
    } catch {
      setErreur("La machine ne répond pas… réessayez dans un instant.");
      setEnvoi(false);
    }
  }

  function soumettre(e: FormEvent) {
    e.preventDefault();
    void entrer(true);
  }

  return (
    <div className="intro" role="dialog" aria-modal="true" aria-labelledby="intro-titre">
      <form className="intro__boite" onSubmit={soumettre}>
        <h1 id="intro-titre" className="intro__titre glitch">
          Machine à Souvenirs
        </h1>
        <p className="intro__sous-titre">Le musée des réussites de l'Humanité · 2006 → 2046</p>
        <p className="intro__texte">
          Vous revenez de 2046… et vos souvenirs du futur s'effacent déjà.
          <br />
          Faites vos jeux : la roulette choisira votre prochaine salle.
        </p>
        <label>
          Votre pseudo (facultatif)
          <input
            ref={champ}
            value={pseudo}
            maxLength={24}
            onChange={(e) => {
              setPseudo(e.target.value);
              setErreur(null);
            }}
            aria-invalid={erreur ? true : undefined}
            aria-describedby={erreur ? "intro-erreur" : undefined}
          />
        </label>
        {erreur && (
          <p id="intro-erreur" role="alert">
            {erreur}
          </p>
        )}
        <button className="btn btn--jeu" type="submit" disabled={envoi}>
          Entrer dans la machine
        </button>
        <button
          className="lien-discret"
          type="button"
          disabled={envoi}
          onClick={() => void entrer(false)}
        >
          Passer l'intro
        </button>
      </form>
    </div>
  );
}
