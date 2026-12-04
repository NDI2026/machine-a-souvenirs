import { afterEach, describe, expect, it, vi } from "vitest";
import stringWidth from "string-width";
import { SALLES_ROUE } from "@mas/core";
import { getOeuvres, getSalles } from "@mas/content";
import { COLONNES, largeur } from "@mas/core/ascii";
import { creerApp } from "../../app";
import { museeService } from "../../services/musee.service";
import { creerModuleTerminal } from "../index";

/**
 * Contraintes du défi « curl-moi ça », vérifiées en CI sur TOUTES les routes du module terminal :
 * - CURL-10 : chaque ligne tient en 80 colonnes, codes ANSI retirés, mesurée avec `string-width` ;
 * - CURL-11 : chaque route répond en moins d'une seconde, sans aucun appel réseau (pas de LLM).
 *
 * Les routes sont lues dans le routeur lui-même : une route ajoutée sans valeurs de test
 * pour ses paramètres fait échouer ce fichier au lieu d'être oubliée.
 */

const BASE = "https://machine-a-souvenirs.example.org";
const CURL = { "user-agent": "curl/8.5.0", accept: "*/*" };
const BUDGET_MS = 1000;

/** Valeurs à essayer pour chaque paramètre de route : toutes les salles. */
const VALEURS: Record<string, Record<string, string[]>> = {
  "/salle/:id": { id: getSalles().map((s) => s.id) },
};

/** Les mêmes routes, avec les paramètres d'URL du site : chaque œuvre, chaque pari. */
const AVEC_PARAMETRES = [
  ...getSalles().flatMap((s) => getOeuvres(s.id).map((o) => `/salle/${s.id}?oeuvre=${o.id}`)),
  "/?roulette",
  ...SALLES_ROUE.map((salle) => `/?roulette=${salle}`),
];

function cheminsConcrets(modele: string): string[] {
  const parametres = [...modele.matchAll(/:(\w+)/g)].map((m) => m[1]!);
  if (parametres.length === 0) return [modele];
  const valeurs = VALEURS[modele];
  if (!valeurs || parametres.some((p) => !valeurs[p]?.length)) {
    throw new Error(`Ajoutez dans VALEURS des valeurs de test pour la route ${modele}`);
  }
  const [premier] = parametres;
  return valeurs[premier!]!.map((v) => modele.replace(`:${premier}`, v));
}

const routesGet = creerModuleTerminal(museeService, { urlPublique: BASE })
  .routes.routes.filter((r) => r.method === "GET")
  .map((r) => r.path);
const modeles = [...new Set(routesGet)];

const TOUS_LES_CHEMINS = [
  ...modeles.flatMap(cheminsConcrets),
  ...AVEC_PARAMETRES,
  "/?nocolor",
  "/salle/inconnue",
  "/salle/espace?oeuvre=inconnue",
  "/une/page/qui/n-existe/pas",
];

// Animation de la roulette : pas d'attente entre les images dans les tests.
const app = creerApp({ urlPublique: BASE, dormir: async () => {} });

/** Toutes les séquences CSI (couleurs, mais aussi curseur de l'animation). */
const SEQUENCES = new RegExp(`${String.fromCodePoint(27)}\\[[0-9;?]*[A-Za-z]`, "g");

describe("inventaire des routes terminal", () => {
  it("n'a que les adresses du site (/, /salle/<id>) et le fichier de la manette", () => {
    expect([...modeles].sort()).toEqual(["/", "/manette.sh", "/salle/:id"]);
    for (const salle of getSalles()) {
      for (const { id } of getOeuvres(salle.id)) {
        expect(TOUS_LES_CHEMINS).toContain(`/salle/${salle.id}?oeuvre=${id}`);
      }
    }
    for (const { id } of getSalles()) expect(TOUS_LES_CHEMINS).toContain(`/salle/${id}`);
  });

  it("refuse une route paramétrée sans valeurs de test", () => {
    expect(() => cheminsConcrets("/collection/:pseudo")).toThrow(/VALEURS/);
  });
});

describe("CURL-10 · tout tient en 80 colonnes (string-width, ANSI retiré)", () => {
  it.each(TOUS_LES_CHEMINS)("%s", async (chemin) => {
    for (const suffixe of ["", chemin.includes("?") ? "&nocolor" : "?nocolor"]) {
      const texte = await (await app.request(chemin + suffixe, { headers: CURL })).text();
      const lignes = texte.split("\n");
      expect(lignes.length).toBeGreaterThan(1);
      for (const [n, ligne] of lignes.entries()) {
        const visible = ligne.replace(SEQUENCES, "");
        // Aucun code de contrôle ne doit rester une fois les couleurs retirées
        // (pas de déplacement de curseur : la copie enregistrée du jury ne les rend pas).
        expect(visible, `${chemin} ligne ${n + 1}`).not.toMatch(/\p{Cc}/u);
        const colonnes = stringWidth(visible);
        expect(colonnes, `${chemin} ligne ${n + 1} : « ${visible} »`).toBeLessThanOrEqual(COLONNES);
        // Notre mesure maison (utilisée pour la mise en page) doit dire la même chose.
        expect(largeur(visible), `${chemin} ligne ${n + 1}`).toBe(colonnes);
      }
    }
  });
});

describe("CURL-11 · moins d'une seconde par route, sans appel réseau", () => {
  afterEach(() => vi.restoreAllMocks());

  it.each(TOUS_LES_CHEMINS)("%s", async (chemin) => {
    const appelsReseau = vi.spyOn(globalThis, "fetch");
    const debut = performance.now();
    const res = await app.request(chemin, { headers: CURL });
    await res.text();
    const duree = performance.now() - debut;
    expect(duree).toBeLessThan(BUDGET_MS);
    expect(appelsReseau).not.toHaveBeenCalled();
  });
});
