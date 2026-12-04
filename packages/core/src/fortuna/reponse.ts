import { compacterEspaces, longueur, retirerInvisibles } from "./texte";

/** Longueur maximale d'une réponse du visiteur (en caractères visibles). */
export const REPONSE_MAX = 500;

/** Au-delà, on refuse sans même nettoyer le texte (protection contre les envois géants). */
const BRUT_MAX = REPONSE_MAX * 8;

export type ErreurReponse = "vide" | "trop_longue" | "invalide";

export type ReponseValidee =
  { ok: true; texte: string } | { ok: false; erreur: ErreurReponse; message: string };

const MESSAGES: Record<ErreurReponse, string> = {
  vide: "Écrivez au moins un mot : Fortuna attend votre réponse.",
  trop_longue: `Votre réponse dépasse ${REPONSE_MAX} caractères : raccourcissez-la un peu.`,
  invalide: "Cette réponse n'est pas du texte lisible.",
};

const refus = (erreur: ErreurReponse): ReponseValidee => ({
  ok: false,
  erreur,
  message: MESSAGES[erreur],
});

/**
 * La règle unique pour toute réponse du visiteur (web, curl, MCP), appliquée **avant** tout
 * appel à l'IA : texte nettoyé (contrôles, ANSI, invisibles), espaces compactés,
 * entre 1 et {@link REPONSE_MAX} caractères.
 */
export function validerReponse(brut: unknown): ReponseValidee {
  if (typeof brut !== "string") return refus("invalide");
  if (brut.length > BRUT_MAX) return refus("trop_longue");
  const texte = compacterEspaces(retirerInvisibles(brut.normalize("NFC")));
  if (texte.length === 0) return refus("vide");
  if (longueur(texte) > REPONSE_MAX) return refus("trop_longue");
  return { ok: true, texte };
}
