/**
 * Source de hasard injectable : renvoie un entier dans [0, maxExclusive[.
 *
 * - En production : `cryptoRng` (cryptographique, côté serveur uniquement).
 * - En test : `seqRng` (déterministe).
 *
 * Ne jamais utiliser `Math.random` pour le jeu : c'est un Security Hotspot SonarCloud
 * et le résultat doit toujours être décidé par le serveur.
 */
export type Rng = (maxExclusive: number) => number;

function verifierBorne(maxExclusive: number): void {
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
    throw new RangeError(`maxExclusive doit être un entier > 0 (reçu : ${maxExclusive})`);
  }
}

/** Fabrique un RNG à partir de `randomInt` de node:crypto (injecté pour rester testable). */
export function creerCryptoRng(randomInt: (max: number) => number): Rng {
  return (maxExclusive) => {
    verifierBorne(maxExclusive);
    return randomInt(maxExclusive);
  };
}

/** RNG déterministe pour les tests : rejoue la séquence en boucle (modulo la borne). */
export function seqRng(sequence: readonly number[]): Rng {
  if (sequence.length === 0) throw new RangeError("La séquence ne peut pas être vide");
  let i = 0;
  return (maxExclusive) => {
    verifierBorne(maxExclusive);
    const valeur = sequence[i % sequence.length]!;
    i += 1;
    return ((valeur % maxExclusive) + maxExclusive) % maxExclusive;
  };
}
