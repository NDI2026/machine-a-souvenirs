import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

/**
 * Bonus « curl -sL SITE/manette.sh | bash » : un petit client clavier pour la version terminal.
 *
 * Règles (ticket CURL-13) :
 * - jamais la réponse principale : l'accueil reste l'écran texte, la manette est une ligne de plus ;
 * - script court et lisible, qui ne fait que des GET curl vers SITE : ni eval, ni sudo,
 *   ni écriture de fichier ; servi à l'identique à tout le monde (SHA-256 affiché dans l'accueil) ;
 * - clavier via /dev/tty, termios sauvegardé (stty -g) et restauré par un trap,
 *   écran alternatif, curseur caché puis réaffiché ;
 * - bash 3.2 (macOS) : ni `declare -A`, ni `mapfile`, ni `${var,,}`.
 */

/**
 * Modèle du script (assets/manette.sh), lu une fois au démarrage.
 * `__SITE__` y est remplacé par l'URL publique.
 */
const MODELE = readFileSync(new URL("../assets/manette.sh", import.meta.url), "utf8");

/**
 * L'URL du site finit dans un script shell : seuls les caractères d'une URL simple sont admis
 * (pas de quote, d'espace, de `$` ni de backquote). Regex ancrée, sans retour arrière ambigu.
 */
const URL_SURE = /^https?:\/\/[A-Za-z0-9.-]+(?::\d{1,5})?(?:\/[A-Za-z0-9._~-]+)*$/;

export function urlSurePourLeShell(base: string): boolean {
  return URL_SURE.test(base);
}

/** Le script pour ce site. Lève une erreur si l'URL ne peut pas être placée dans du shell. */
export function scriptManette(base: string): string {
  if (!urlSurePourLeShell(base)) throw new Error(`URL non admise dans la manette : ${base}`);
  return MODELE.replaceAll("__SITE__", base);
}

/** Empreinte SHA-256 du script servi pour ce site (affichée dans l'accueil). */
export function empreinteManette(base: string): string {
  return createHash("sha256").update(scriptManette(base)).digest("hex");
}
