import type { Context } from "hono";
import { creerPalette } from "@mas/core/ascii";
import type { Contexte } from "../models/terminal.model";

/** Retire les « / » finaux (sans regex, pour éviter tout retour arrière coûteux). */
function sansBarreFinale(url: string): string {
  let fin = url.length;
  while (fin > 0 && url[fin - 1] === "/") fin--;
  return url.slice(0, fin);
}

/** Contexte d'affichage d'une requête : URL à mettre dans les commandes, couleurs ou non. */
export function creerLecteurContexte(urlPublique: string | undefined) {
  return (c: Context): Contexte => {
    const url = new URL(c.req.url);
    const couleurs = !url.searchParams.has("nocolor");
    return {
      // Une variable PUBLIC_URL vide compte comme absente.
      base: sansBarreFinale(urlPublique?.trim() ? urlPublique : url.origin),
      palette: creerPalette(couleurs),
      couleurs,
    };
  };
}
