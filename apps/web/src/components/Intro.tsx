import { useEffect, useRef, useState, type FormEvent } from "react";
import { api } from "../api";

interface Props {
  onEntrer: () => void;
}

/** Écran d'arrivée : le retour de 2046. La visite est anonyme, rien n'est demandé au visiteur. */
export function Intro({ onEntrer }: Readonly<Props>) {
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const bouton = useRef<HTMLButtonElement>(null);

  useEffect(() => bouton.current?.focus(), []);

  async function entrer(e: FormEvent) {
    e.preventDefault();
    setErreur(null);
    setEnvoi(true);
    try {
      await api.session();
      onEntrer();
    } catch {
      setErreur("La machine ne répond pas… réessayez dans un instant.");
      setEnvoi(false);
    }
  }

  return (
    <div className="intro" role="dialog" aria-modal="true" aria-labelledby="intro-titre">
      <form className="intro__boite" onSubmit={(e) => void entrer(e)}>
        <h1 id="intro-titre" className="intro__titre">
          Machine à Souvenirs
        </h1>
        <p className="intro__sous-titre">Le musée des réussites de l'Humanité · 2006 → 2046</p>
        <p className="intro__texte">
          Vous revenez de 2046… et vos souvenirs du futur s'effacent déjà.
          <br />
          Faites vos jeux : la roulette choisira votre prochaine salle.
        </p>
        {erreur && (
          <p id="intro-erreur" role="alert">
            {erreur}
          </p>
        )}
        <button ref={bouton} className="btn btn--principal" type="submit" disabled={envoi}>
          Entrer dans la machine
        </button>
      </form>
    </div>
  );
}
