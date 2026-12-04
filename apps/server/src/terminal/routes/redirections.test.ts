import { describe, expect, it } from "vitest";
import { getOeuvre } from "@mas/content";
import { creerApp } from "../../app";

const BASE = "https://machine-a-souvenirs.example.org";
const CURL = { "user-agent": "curl/8.5.0", accept: "*/*" };
const trouNoir = getOeuvre("trou-noir-2019")!;

describe("redirections vers l'adresse exacte (curl -L les suit)", () => {
  const app = creerApp({ urlPublique: BASE });
  const lieu = async (chemin: string) => {
    const res = await app.request(chemin, { headers: CURL });
    return [res.status, res.headers.get("location")];
  };

  it("une salle écrite à la main : nom, accents, majuscules", async () => {
    expect(await lieu("/salle/Planète")).toEqual([301, "/salle/planete"]);
    expect(await lieu(`/salle/${encodeURIComponent("Numérique & IA")}`)).toEqual([
      301,
      "/salle/numerique",
    ]);
    expect(await lieu("/salle/ESPACE?nocolor")).toEqual([301, "/salle/espace?nocolor"]);
  });

  it("une œuvre par son titre, ou demandée dans une autre salle", async () => {
    const titre = encodeURIComponent(trouNoir.titre);
    expect(await lieu(`/salle/espace?oeuvre=${titre}`)).toEqual([
      301,
      "/salle/espace?oeuvre=trou-noir-2019",
    ]);
    expect(await lieu("/salle/espace?oeuvre=metoo-2017")).toEqual([
      301,
      "/salle/societe?oeuvre=metoo-2017",
    ]);
  });

  it("rien d'approchant : 404, pas de redirection ; un navigateur n'est jamais redirigé", async () => {
    expect((await lieu("/salle/lune"))[0]).toBe(404);
    const navigateur = await app.request("/salle/Planète", {
      headers: { "user-agent": "Mozilla/5.0", accept: "text/html" },
    });
    expect(navigateur.status).not.toBe(301);
  });
});
