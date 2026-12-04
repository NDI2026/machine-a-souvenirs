import { describe, expect, it } from "vitest";
import {
  ARTEFACTS,
  CONTENU_BRUT,
  SALLE_IDS,
  chargerCatalogue,
  depuisFichierEquipe,
  fichierModele,
  getOeuvre,
  getOeuvres,
  getSalle,
  getSalles,
  versPublique,
  idSalle,
  resumeDe,
} from "./index";

/** Œuvre minimale au format de l'équipe (seuls les champs rédactionnels). */
const oeuvreEquipe = {
  nom: "Test",
  "chemin de l'image": "test-2020.png",
  annee: 2020,
  statut: "reel",
  pourquoi: "Pourquoi.",
  description: "Une première phrase. Une seconde phrase.",
};
const fichier = (...oeuvres: object[]) => [{ nom: "Espace", oeuvres }];

describe("contenu réel du musée", () => {
  it("se charge sans erreur", () => {
    expect(() => chargerCatalogue()).not.toThrow();
  });

  it("contient les 7 salles, dont une seule secrète", () => {
    expect(
      getSalles()
        .map((s) => s.id)
        .sort(),
    ).toEqual([...SALLE_IDS].sort());
    expect(getSalles().filter((s) => s.secrete)).toHaveLength(1);
  });

  it("a au moins deux œuvres par salle, et au plus huit (un socle chacune)", () => {
    for (const id of SALLE_IDS) {
      expect(getOeuvres(id).length).toBeGreaterThanOrEqual(2);
      expect(getOeuvres(id).length).toBeLessThanOrEqual(8);
    }
  });

  it("couvre toutes les salles du fichier de l'équipe", () => {
    const noms = (CONTENU_BRUT as { nom: string }[]).map((s) => idSalle(s.nom));
    expect([...noms].sort()).toEqual([...SALLE_IDS].sort());
  });

  it("donne à chaque œuvre un tableau, une statuette et un quiz de trois questions", () => {
    for (const id of SALLE_IDS) {
      for (const o of getOeuvres(id)) {
        expect(o.image).toBe(`${o.id}.webp`);
        expect(o.credit?.licence).toBeTruthy();
        expect(ARTEFACTS).toContain(o.artefact);
        expect(o.quiz).toHaveLength(3);
      }
    }
  });

  it("remplit les six écrans de la salle zéro, chacun avec son taux d'authenticité", () => {
    const archives = getOeuvres("zero");
    expect(archives).toHaveLength(6);
    for (const o of archives) expect(o.description).toMatch(/Authenticité : \d+\s%/);
  });

  it("classe la salle zéro en archives corrompues", () => {
    expect(getOeuvres("zero").every((o) => o.statut === "corrompu")).toBe(true);
    expect(
      SALLE_IDS.filter((s) => s !== "zero").every((s) =>
        getOeuvres(s).every((o) => o.statut !== "corrompu"),
      ),
    ).toBe(true);
  });

  it("trie les œuvres par année", () => {
    const annees = getOeuvres("numerique").map((o) => o.annee);
    expect(annees).toEqual([...annees].sort((a, b) => a - b));
  });

  it("retrouve une salle et une œuvre par id", () => {
    expect(getSalle("espace")?.nom).toBe("Espace");
    expect(getSalle("inconnue")).toBeUndefined();
    expect(getOeuvre("trou-noir-2019")?.salle).toBe("espace");
    expect(getOeuvre("inconnue")).toBeUndefined();
  });

  it("déduit le fichier 3D d'une œuvre", () => {
    const trouNoir = getOeuvre("trou-noir-2019")!;
    expect(fichierModele(trouNoir)).toBe("trou-noir-2019.glb");
    expect(fichierModele({ ...trouNoir, modele: "autre.glb" })).toBe("autre.glb");
  });
});

describe("lecture du fichier de l'équipe", () => {
  it("reconnaît les salles par leur nom en clair, accents compris", () => {
    expect(idSalle("Numérique")).toBe("numerique");
    expect(idSalle(" Société ")).toBe("societe");
    expect(idSalle("Zero")).toBe("zero");
    expect(idSalle("Cuisine")).toBeNull();
  });

  it("résume une description par sa première phrase", () => {
    expect(resumeDe("Une phrase. Une autre.")).toBe("Une phrase.");
    expect(resumeDe("Sans point final")).toBe("Sans point final");
    expect(resumeDe("Il gagne 2,5 km/h. Fin.")).toBe("Il gagne 2,5 km/h.");
  });

  it("coupe un résumé trop long sur un mot entier", () => {
    expect(resumeDe(`${"a".repeat(300)}.`)).toBe(`${"a".repeat(279)}…`);
    const resume = resumeDe(`${"mot ".repeat(120)}fin.`);
    expect(resume.length).toBeLessThanOrEqual(280);
    expect(resume.endsWith("mot…")).toBe(true);
  });

  it("complète une œuvre qui n'a que les champs rédactionnels", () => {
    const [o] = depuisFichierEquipe(fichier(oeuvreEquipe));

    expect(o).toMatchObject({
      id: "test-2020",
      salle: "espace",
      titre: "Test",
      image: "test-2020.png",
      resume: "Une première phrase.",
      auteurs: "Équipe du musée",
      alt: "Test",
      quiz: [],
      questions: [],
      aVerifier: false,
      carte: { rarete: "rare" },
    });
    expect(o?.artefact).toBeUndefined();
  });

  it("garde les champs ajoutés par l'équipe", () => {
    const [o] = depuisFichierEquipe(
      fichier({
        ...oeuvreEquipe,
        auteurs: "NASA",
        resume: "Court.",
        alt: "Une image.",
        artefact: "globe",
        carte: { rarete: "epique", impact: 1, audace: 2, eco: 3 },
        aVerifier: true,
        credit: { auteur: "NASA", licence: "Domaine public", source: "https://nasa.gov/" },
      }),
    );

    expect(o).toMatchObject({
      auteurs: "NASA",
      resume: "Court.",
      alt: "Une image.",
      artefact: "globe",
      carte: { rarete: "epique", impact: 1 },
      aVerifier: true,
      credit: { auteur: "NASA", source: "https://nasa.gov/" },
    });
  });

  it("refuse une salle inconnue en la nommant", () => {
    expect(() => depuisFichierEquipe([{ nom: "Cuisine", oeuvres: [] }])).toThrow(/Cuisine/);
  });

  it("refuse une année hors 2006-2046 en citant le fichier", () => {
    expect(() => depuisFichierEquipe(fichier({ ...oeuvreEquipe, annee: 1999 }))).toThrow(
      /salle\.json[\s\S]*annee/,
    );
  });

  it("refuse un nom d'image qui ne peut pas servir d'identifiant", () => {
    expect(() =>
      depuisFichierEquipe(fichier({ ...oeuvreEquipe, "chemin de l'image": "Mon Image.PNG" })),
    ).toThrow(/kebab-case/);
  });

  it("refuse un crédit dont la source n'est pas une adresse web", () => {
    const credit = { auteur: "NASA", licence: "PD", source: "pas une url" };
    expect(() => depuisFichierEquipe(fichier({ ...oeuvreEquipe, credit }))).toThrow(/credit/);
  });

  it("refuse une statuette inconnue", () => {
    expect(() => depuisFichierEquipe(fichier({ ...oeuvreEquipe, artefact: "licorne" }))).toThrow(
      /artefact/,
    );
  });

  it("refuse un quiz dont la bonne réponse n'existe pas", () => {
    const quiz = [{ q: "?", choix: ["a", "b"], bonne: 5 }];
    expect(() => depuisFichierEquipe(fichier({ ...oeuvreEquipe, quiz }))).toThrow(/bonne/);
  });

  it("lit les questions ouvertes (espaces retirés) et refuse une réponse vide", () => {
    const questions = [{ q: " Combien d'observatoires ? ", reponse: " Huit " }];
    const [o] = depuisFichierEquipe(fichier({ ...oeuvreEquipe, questions }));
    expect(o?.questions).toEqual([{ q: "Combien d'observatoires ?", reponse: "Huit" }]);

    const vide = [{ q: "Combien ?", reponse: "  " }];
    expect(() => depuisFichierEquipe(fichier({ ...oeuvreEquipe, questions: vide }))).toThrow(
      /questions/,
    );
  });
});

describe("versPublique", () => {
  it("retire les questions ouvertes et leurs réponses, garde le reste", () => {
    const [o] = depuisFichierEquipe(
      fichier({ ...oeuvreEquipe, questions: [{ q: "Combien ?", reponse: "Huit" }] }),
    );
    const publique = versPublique(o!);
    expect(publique).not.toHaveProperty("questions");
    expect(Object.keys(publique).sort()).toEqual(
      Object.keys(o!)
        .filter((cle) => cle !== "questions")
        .sort(),
    );
    expect(publique.titre).toBe(o!.titre);
  });
});

describe("cohérence du catalogue", () => {
  const salles = getSalles();

  it("accepte un contenu valide", () => {
    const { oeuvres } = chargerCatalogue(salles, fichier(oeuvreEquipe));
    expect(oeuvres.map((o) => o.id)).toEqual(["test-2020"]);
  });

  it("refuse les identifiants en double", () => {
    expect(() =>
      chargerCatalogue(salles, fichier(oeuvreEquipe, { ...oeuvreEquipe, nom: "Bis" })),
    ).toThrow(/double/);
  });

  it("refuse une œuvre dont la salle n'est pas déclarée", () => {
    const sansEspace = salles.filter((s) => s.id !== "espace");
    expect(() => chargerCatalogue(sansEspace, fichier(oeuvreEquipe))).toThrow(/salle inconnue/);
  });
});
