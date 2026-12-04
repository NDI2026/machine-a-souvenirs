import type { Oeuvre, Salle } from "@mas/content";

export interface QuestionIa {
  id: string;
  salleId: string;
  question: string;
  indice: string;
  /** Mots-clés acceptés tant que l'évaluation est statique (remplacés ensuite par une API IA). */
  motsClesAttendus: string[];
}

export interface ResultatVerificationIa {
  valide: boolean;
  explication: string;
}

/**
 * Interface du service de quiz mémoriel.
 * Aujourd'hui : implémentation statique (`creerQuizIaStatique`).
 * Demain : branchement direct vers une API d'IA générative sans modifier le contrôleur.
 */
export interface QuizIaService {
  genererQuestion(salle: Salle, oeuvres: Oeuvre[]): Promise<QuestionIa>;
  verifierReponse(
    salle: Salle,
    questionId: string | undefined,
    reponse: string,
  ): Promise<ResultatVerificationIa>;
}

/** Normalise une chaîne (sans accents, en minuscules, espaces simplifiés). */
export function normaliserTexte(texte: string): string {
  return texte
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const QUESTIONS_STATIQUES: Record<string, Omit<QuestionIa, "salleId">[]> = {
  espace: [
    {
      id: "espace-trou-noir",
      question: "Comment s'appelle le trou noir photographié en 2019 par l'EHT ?",
      indice: "Un nom court commençant par M et suivi d'un nombre.",
      motsClesAttendus: ["m87", "m 87"],
    },
    {
      id: "espace-ingenuity",
      question: "Sur quelle planète le petit hélicoptère Ingenuity a-t-il volé en 2021 ?",
      indice: "La planète rouge.",
      motsClesAttendus: ["mars"],
    },
    {
      id: "espace-dart",
      question: "Comment s'appelle l'astéroïde percuté par la sonde DART en 2022 ?",
      indice: "Une petite lune d'astéroïde commençant par D.",
      motsClesAttendus: ["dimorphos"],
    },
    {
      id: "espace-artemis",
      question: "Quel programme spatial prépare la base lunaire permanente (suite d'Apollo) ?",
      indice: "Le nom de la déesse sœur jumelle d'Apollon.",
      motsClesAttendus: ["artemis"],
    },
  ],
  planete: [
    {
      id: "planete-cop21",
      question: "Quelle conférence de l'ONU a adopté l'Accord de Paris en 2015 ?",
      indice: "COP suivie d'un numéro (entre 20 et 25).",
      motsClesAttendus: ["cop21", "cop 21"],
    },
    {
      id: "planete-coraux",
      question: "Quel écosystème marin retrouve vie en 2035 grâce aux pépinières sous-marines ?",
      indice: "Ils abritent environ 25 % des espèces marines.",
      motsClesAttendus: ["corail", "coraux", "recif", "recifs"],
    },
    {
      id: "planete-fusion",
      question:
        "Quelle étoile produit son énergie par fusion nucléaire, comme le tokamak de 2041 ?",
      indice: "L'étoile au centre de notre système.",
      motsClesAttendus: ["soleil"],
    },
  ],
  mobilite: [
    {
      id: "mobilite-mirai",
      question: "Que rejette uniquement au pot d'échappement la Toyota Mirai à hydrogène ?",
      indice: "Un élément vital, liquide ou en vapeur.",
      motsClesAttendus: ["eau", "vapeur", "h2o"],
    },
    {
      id: "mobilite-tgv",
      question: "Quel constructeur a conçu la rame du TGV record de 2007 (574,8 km/h) ?",
      indice: "Un grand constructeur ferroviaire français.",
      motsClesAttendus: ["alstom"],
    },
    {
      id: "mobilite-zeroe",
      question: "Quel nom portent les concepts d'avion à hydrogène présentés par Airbus en 2020 ?",
      indice: "Commence par ZERO.",
      motsClesAttendus: ["zeroe"],
    },
  ],
  numerique: [
    {
      id: "numerique-rust",
      question: "Quelle organisation a soutenu le développement de Rust à ses débuts ?",
      indice: "L'organisation derrière le navigateur Firefox.",
      motsClesAttendus: ["mozilla"],
    },
    {
      id: "numerique-bitcoin",
      question: "Quel pseudonyme signe le texte fondateur du Bitcoin en 2008-2009 ?",
      indice: "Prénom Satoshi...",
      motsClesAttendus: ["satoshi", "nakamoto"],
    },
    {
      id: "numerique-quantique",
      question: "Comment s'appelle l'unité d'information d'un ordinateur quantique ?",
      indice: "Ressemble à « bit », avec un « qu » devant.",
      motsClesAttendus: ["qubit", "qubits"],
    },
    {
      id: "numerique-ia",
      question: "Quelle entreprise a lancé ChatGPT fin 2022 ?",
      indice: "Un laboratoire d'IA dont le nom commence par Open.",
      motsClesAttendus: ["openai"],
    },
  ],
  societe: [
    {
      id: "societe-nuit",
      question: "En quelle année a eu lieu la première édition de la Nuit de l'Info ?",
      indice: "Juste après 2006.",
      motsClesAttendus: ["2007"],
    },
    {
      id: "societe-mariage",
      question: "Dans quelle ville a eu lieu le premier mariage pour tous en mai 2013 ?",
      indice: "Une grande ville du sud de la France (Hérault).",
      motsClesAttendus: ["montpellier"],
    },
    {
      id: "societe-olympe",
      question: "Qui a écrit la Déclaration des droits de la femme et de la citoyenne en 1791 ?",
      indice: "Olympe de ...",
      motsClesAttendus: ["olympe", "gouges"],
    },
  ],
  loisirs: [
    {
      id: "loisirs-minecraft",
      question: "En quelle année Minecraft sort-il en version officielle ?",
      indice: "Au tout début des années 2010 (18 novembre ...).",
      motsClesAttendus: ["2011"],
    },
    {
      id: "loisirs-paris2024",
      question: "Dans quelle ville se sont déroulés les Jeux paralympiques d'été de 2024 ?",
      indice: "La capitale de la France.",
      motsClesAttendus: ["paris"],
    },
    {
      id: "loisirs-musee",
      question: "Combien de salles compte le musée holographique (salle secrète comprise) ?",
      indice: "Entre 5 et 10.",
      motsClesAttendus: ["7", "sept"],
    },
  ],
  zero: [
    {
      id: "zero-nobel",
      question: "Dans quelle ville est remis le prix Nobel de la paix ?",
      indice: "La capitale de la Norvège.",
      motsClesAttendus: ["oslo"],
    },
    {
      id: "zero-eiffel",
      question: "En quelle année la tour Eiffel a-t-elle été inaugurée ?",
      indice: "Centenaire de la Révolution française (1789 + 100).",
      motsClesAttendus: ["1889"],
    },
    {
      id: "zero-cnil",
      question:
        "Quelle autorité française protège les données personnelles (face aux pubs dans les rêves) ?",
      indice: "Sigle en 4 lettres commençant par C.",
      motsClesAttendus: ["cnil"],
    },
  ],
};

function questionSecours(salle: Salle, oeuvres: Oeuvre[]): QuestionIa {
  const premiere = oeuvres[0];
  if (premiere) {
    return {
      id: `${salle.id}-secours`,
      salleId: salle.id,
      question: `En quelle année se situe l'œuvre « ${premiere.titre} » ?`,
      indice: "Consultez la liste des œuvres dans la salle.",
      motsClesAttendus: [String(premiere.annee)],
    };
  }
  return {
    id: `${salle.id}-generique`,
    salleId: salle.id,
    question: `Quel est le nom de la machine de la salle ${salle.nom} ?`,
    indice: "Regardez le sous-titre de la salle.",
    motsClesAttendus: [normaliserTexte(salle.machine)],
  };
}

function reponseCorrespond(reponseNormalisee: string, motsCles: string[]): boolean {
  if (!reponseNormalisee) return false;
  const compacte = reponseNormalisee.replace(/\s+/g, "");
  return motsCles.some((mot) => {
    const cible = normaliserTexte(mot);
    if (!cible) return false;
    return reponseNormalisee.includes(cible) || compacte.includes(cible.replace(/\s+/g, ""));
  });
}

export function creerQuizIaStatique(
  choisirIndex = (max: number) => Math.floor(Math.random() * max),
): QuizIaService {
  return {
    async genererQuestion(salle, oeuvres) {
      const banque = QUESTIONS_STATIQUES[salle.id];
      if (!banque || banque.length === 0) {
        return questionSecours(salle, oeuvres);
      }
      const index = choisirIndex(banque.length);
      const selection = banque[index] ?? banque[0]!;
      return { ...selection, salleId: salle.id };
    },

    async verifierReponse(salle, questionId, reponse) {
      const reponseNormalisee = normaliserTexte(reponse);
      if (!reponseNormalisee) {
        return {
          valide: false,
          explication: "Aucune réponse détectée. Ajoutez ?reponse=... à l'URL.",
        };
      }

      const banque = QUESTIONS_STATIQUES[salle.id] ?? [];
      const cible = questionId ? banque.find((q) => q.id === questionId) : undefined;
      const questionsAVerifier = cible ? [cible] : banque;

      const valide = questionsAVerifier.some((q) =>
        reponseCorrespond(reponseNormalisee, q.motsClesAttendus),
      );

      return valide
        ? {
            valide: true,
            explication: `Souvenir confirmé pour la salle ${salle.nom}. Accès à la roulette accordé.`,
          }
        : {
            valide: false,
            explication: "La réponse ne correspond pas aux archives de cette salle.",
          };
    },
  };
}
