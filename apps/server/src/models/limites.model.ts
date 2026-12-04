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
  /** Écritures du catalogue (routes CRUD, réservées à l'administration). */
  catalogue: RegleDebit;
  /** Vérification du questionnaire de sortie : chaque appel sollicite l'IA (Azure), donc payant. */
  questionnaire: RegleDebit;
  /** Taille maximale d'un corps JSON, en octets. */
  corpsMaxOctets: number;
  /** Taille maximale d'un corps JSON du catalogue (une salle entière avec ses œuvres). */
  corpsCatalogueMaxOctets: number;
  /** Taille maximale du corps d'une vérification (3 réponses libres). */
  corpsQuestionnaireMaxOctets: number;
  /** Nombre maximal de sessions gardées en mémoire. */
  sessionsMax: number;
}

const MINUTE = 60_000;

export const LIMITES_PAR_DEFAUT: Limites = {
  api: { max: 120, fenetreMs: MINUTE },
  session: { max: 10, fenetreMs: MINUTE },
  roulette: { max: 30, fenetreMs: MINUTE },
  catalogue: { max: 30, fenetreMs: MINUTE },
  questionnaire: { max: 10, fenetreMs: MINUTE },
  corpsMaxOctets: 1024,
  corpsCatalogueMaxOctets: 128 * 1024,
  corpsQuestionnaireMaxOctets: 8 * 1024,
  sessionsMax: 10_000,
};
