import type { ContenuSalle } from "./contenu";

/**
 * Deux salles factices pour développer et tester Fortuna sans attendre le contenu final (#40).
 * - `factice-reelle` : faits réels et vérifiables (2006-2026).
 * - `factice-future` : faits **inventés**, très précis (noms, dates, chiffres), impossibles à
 *   deviner : une question sur cette salle ne peut s'appuyer que sur sa fiction.
 * Les œuvres respectent le schéma `OeuvreSchema` de @mas/content (vérifié dans les tests serveur).
 */
export const SALLE_FACTICE_REELLE: ContenuSalle = {
  id: "factice-reelle",
  nom: "Salle factice des faits réels",
  oeuvres: [
    {
      id: "ingenuity-2021",
      titre: "Ingenuity, premier vol motorisé sur une autre planète",
      annee: 2021,
      statut: "reel",
      auteurs: "NASA, Jet Propulsion Laboratory",
      resume:
        "Le 19 avril 2021, un petit hélicoptère s'élève de quelques mètres au-dessus de Mars.",
      description:
        "Arrivé sur Mars accroché sous le rover Perseverance, l'hélicoptère Ingenuity réalise le " +
        "19 avril 2021 le premier vol motorisé et contrôlé sur une autre planète, dans une " +
        "atmosphère cent fois moins dense que celle de la Terre. Prévu pour cinq vols, il en " +
        "effectue finalement 72.",
      pourquoi: "Il ouvre la voie à l'exploration aérienne des autres mondes.",
      quiz: [
        {
          q: "Sous quel rover Ingenuity a-t-il voyagé jusqu'à Mars ?",
          choix: ["Curiosity", "Perseverance", "Opportunity"],
          bonne: 1,
        },
      ],
    },
    {
      id: "philae-2014",
      titre: "Philae se pose sur une comète",
      annee: 2014,
      statut: "reel",
      auteurs: "Agence spatiale européenne (ESA)",
      resume: "En novembre 2014, l'atterrisseur Philae se pose sur la comète Tchouri.",
      description:
        "Largué par la sonde Rosetta après dix ans de voyage, l'atterrisseur Philae se pose le " +
        "12 novembre 2014 sur la comète 67P/Tchourioumov-Guérassimenko. C'est le premier " +
        "atterrissage contrôlé d'un engin humain sur un noyau de comète.",
      pourquoi: "On touche pour la première fois un vestige de la naissance du système solaire.",
    },
  ],
};

export const SALLE_FACTICE_FUTURE: ContenuSalle = {
  id: "factice-future",
  nom: "Salle factice des souvenirs du futur",
  oeuvres: [
    {
      id: "thalassa-7-2037",
      titre: "La ferme d'algues Thalassa-7",
      annee: 2037,
      statut: "futur",
      auteurs: "Coopérative Brisemer, dirigée par l'ingénieure Ilka Varenne",
      resume: "En 2037, au large de Sète, une ferme flottante capte 412 000 tonnes de CO2 par an.",
      description:
        "Souvenir du futur : en 2037, la coopérative Brisemer ancre au large de Sète la ferme " +
        "Thalassa-7, un anneau flottant de 9 kilomètres où poussent des algues brunes. Elle capte " +
        "412 000 tonnes de CO2 par an et nourrit 30 000 personnes avec sa farine verte.",
      pourquoi: "La mer devient un puits de carbone qui nourrit aussi les humains.",
    },
    {
      id: "pont-orme-2043",
      titre: "Le pont vivant d'Orme-la-Haute",
      annee: 2043,
      statut: "futur",
      auteurs: "Le collectif de botanistes Racines Communes",
      resume:
        "En 2043, un pont de racines guidées pendant 18 ans relie les deux rives de la Lieuse.",
      description:
        "Souvenir du futur : en 2043, le village d'Orme-la-Haute inaugure un pont de 64 mètres " +
        "fait de racines de figuiers étrangleurs guidées pendant 18 ans au-dessus de la rivière " +
        "Lieuse. Il supporte 40 personnes à la fois et se répare tout seul.",
      pourquoi: "Une infrastructure qui pousse au lieu d'être construite, et qui dure des siècles.",
    },
  ],
};
