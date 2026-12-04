/** Une règle de limitation : au plus `max` requêtes par client sur `fenetreMs`. */
export interface RegleDebit {
  max: number;
  fenetreMs: number;
}

/** Garde-fous du serveur : tous remplaçables dans les tests via `Dependances.limites`. */
export interface Limites {
  /** Toute l'API, par client. */
  api: RegleDebit;
  /** Création de session (écrit en mémoire : la plus coûteuse à inonder). */
  session: RegleDebit;
  /** Tirage de la roulette. */
  roulette: RegleDebit;
  /** Appels à l'IA de Fortuna (question de retour, réponse), par adresse IP. */
  fortunaIp: RegleDebit;
  /** Appels à l'IA de Fortuna, par session : on peut réessayer, mais pas inonder. */
  fortunaSession: RegleDebit;
  /** Taille maximale d'un corps JSON, en octets. */
  corpsMaxOctets: number;
  /** Taille maximale du corps d'une réponse à Fortuna (500 caractères, accents et emojis compris). */
  reponseMaxOctets: number;
  /** Nombre maximal de sessions gardées en mémoire. */
  sessionsMax: number;
}

const MINUTE = 60_000;

export const LIMITES_PAR_DEFAUT: Limites = {
  api: { max: 120, fenetreMs: MINUTE },
  session: { max: 10, fenetreMs: MINUTE },
  roulette: { max: 30, fenetreMs: MINUTE },
  fortunaIp: { max: 30, fenetreMs: MINUTE },
  fortunaSession: { max: 10, fenetreMs: MINUTE },
  corpsMaxOctets: 1024,
  reponseMaxOctets: 4096,
  sessionsMax: 10_000,
};
