import { describe, expect, it } from "vitest";
import { ROUE, seqRng, type Rng } from "@mas/core";
import { sansAnsi } from "@mas/core/ascii";
import { creerApp } from "../../app";
import { museeService } from "../../services/musee.service";
import { creerModuleTerminal } from "../index";
import { LIMITES_ROULETTE_PAR_DEFAUT, type OptionsTerminal } from "../models/terminal.model";

const BASE = "https://machine-a-souvenirs.example.org";
const CURL = { "user-agent": "curl/8.5.0", accept: "*/*" };
const ESC = String.fromCodePoint(27);
const SEQUENCES = new RegExp(`${ESC}\\[[0-9;?]*[A-Za-z]`, "g");
const sansDormir = async () => {};

/** Un RNG dont le premier tirage donne la case `index`. */
const rngVers = (index: number): Rng => seqRng([index, 500, 250, 1800]);

const appTerminal = (options: OptionsTerminal) => {
  const { routes, introuvable } = creerModuleTerminal(museeService, {
    urlPublique: BASE,
    dormir: sansDormir,
    ...options,
  });
  routes.notFound(introuvable);
  return routes;
};

const lire = async (res: Response) => sansAnsi((await res.text()).replace(SEQUENCES, ""));

describe("la roulette est dans le hall : même adresse que le site", () => {
  it("un navigateur sur /?roulette passe son chemin (front 3D)", async () => {
    const app = creerApp({ urlPublique: BASE });
    app.get("/", (c) => c.html("<html>3D</html>"));
    const res = await app.request("/?roulette", { headers: { "user-agent": "Mozilla/5.0" } });
    expect(await res.text()).toBe("<html>3D</html>");
  });

  it("un navigateur qui poste sur / n'est pas compté comme un lancer", async () => {
    const app = appTerminal({
      limitesRoulette: { ...LIMITES_ROULETTE_PAR_DEFAUT, debit: { max: 1, fenetreMs: 60_000 } },
    });
    for (let i = 0; i < 3; i++) {
      const res = await app.request("/", {
        method: "POST",
        headers: {
          "user-agent": "Mozilla/5.0",
          "content-type": "application/x-www-form-urlencoded",
        },
        body: "pari=espace",
      });
      expect(res.status).toBe(404);
    }
    expect((await app.request("/?roulette", { headers: CURL })).status).toBe(200);
  });

  it("l'accueil sans paramètre n'est pas limité comme un lancer", async () => {
    const app = appTerminal({
      limitesRoulette: { ...LIMITES_ROULETTE_PAR_DEFAUT, debit: { max: 1, fenetreMs: 60_000 } },
    });
    for (let i = 0; i < 3; i++)
      expect((await app.request("/", { headers: CURL })).status).toBe(200);
  });
});

describe("GET /?roulette", () => {
  it("diffuse l'animation puis le résultat, curseur caché puis réaffiché", async () => {
    const app = appTerminal({ rng: rngVers(12) });
    const res = await app.request("/?roulette", { headers: CURL });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toMatch(/^text\/plain; charset=utf-8/i);
    expect(res.headers.get("cache-control")).toMatch(/no-store/);
    const brut = await res.text();
    expect(brut.startsWith(`${ESC}[?25l`)).toBe(true);
    expect(brut).toContain(`${ESC}[?25h`);
    // Des dizaines d'images redessinées en place.
    expect(brut.match(new RegExp(`${ESC}\\[22A`, "g"))!.length).toBeGreaterThan(50);
    const texte = sansAnsi(brut.replace(SEQUENCES, ""));
    expect(texte).toContain("Rien ne va plus !");
    expect(texte).toContain(`Case 12 · noire · ● ${"ESPACE"}`);
    expect(ROUE[12]).toBe("espace");
    // Puis la redirection : le portail s'ouvre, et la page de la salle tirée s'affiche.
    expect(texte).toContain("Ouverture du portail vers Espace");
    expect(texte).toContain("LA ROULETTE VOUS CONDUIT DANS LA SALLE ESPACE");
    expect(texte).toContain("SALLE · ESPACE");
  });

  it("le pari est la valeur du paramètre, avec un pseudo", async () => {
    const app = appTerminal({ rng: rngVers(12) });
    const gagne = await lire(await app.request("/?roulette=espace", { headers: CURL }));
    expect(gagne).toContain("Votre pari sur Espace : GAGNÉ ! (6 chances sur 37)");
    const perdu = await lire(
      await app.request("/?roulette=PLANETE&pseudo=clem", { headers: CURL }),
    );
    expect(perdu).toContain("Pari de clem sur Planète & Énergie : perdu.");
  });

  it("la case verte reste mystérieuse", async () => {
    const app = appTerminal({ rng: rngVers(0) });
    const texte = await lire(await app.request("/?roulette=zero", { headers: CURL }));
    expect(texte).toContain("Case 0 · verte · ● ? ? ?");
    expect(texte).toContain("1 chance sur 37");
    expect(texte).not.toContain("Archives Corrompues");
  });

  it("refuse un pari ou un pseudo invalide (400, en texte)", async () => {
    const app = appTerminal({});
    for (const chemin of ["/?roulette=lune", "/?roulette&pseudo=%3Cscript%3E"]) {
      const res = await app.request(chemin, { headers: CURL });
      expect(res.status).toBe(400);
      expect(await lire(res)).toContain("PARI INVALIDE");
    }
  });

  it("au-delà de 7 s, coupe l'animation et saute à la roue arrêtée", async () => {
    let horloge = 0;
    const app = appTerminal({
      rng: rngVers(5),
      maintenant: () => horloge,
      dormir: async () => {
        horloge += 1000; // un serveur très lent : chaque image « prend » une seconde
      },
    });
    const brut = await (await app.request("/?roulette", { headers: CURL })).text();
    const redessins = brut.match(new RegExp(`${ESC}\\[22A`, "g"))?.length ?? 0;
    expect(redessins).toBeLessThan(10);
    expect(sansAnsi(brut.replace(SEQUENCES, ""))).toContain("Case 5 ·");
  });

  it("trop d'animations en cours : le résultat fixe, tout de suite", async () => {
    const app = appTerminal({
      rng: rngVers(3),
      limitesRoulette: { ...LIMITES_ROULETTE_PAR_DEFAUT, animationsSimultanees: 0 },
    });
    const brut = await (await app.request("/?roulette", { headers: CURL })).text();
    expect(brut).not.toContain(`${ESC}[22A`);
    expect(sansAnsi(brut)).toContain("Case 3 ·");
  });

  it("limite les lancers par client, avec une réponse texte", async () => {
    const app = appTerminal({
      limitesRoulette: { ...LIMITES_ROULETTE_PAR_DEFAUT, debit: { max: 1, fenetreMs: 60_000 } },
    });
    expect((await app.request("/?roulette", { headers: CURL })).status).toBe(200);
    const refus = await app.request("/?roulette", { headers: CURL });
    expect(refus.status).toBe(429);
    expect(refus.headers.get("retry-after")).toBeTruthy();
    expect(await lire(refus)).toContain("LE CROUPIER SOUFFLE UN PEU");
  });
});

describe("POST /", () => {
  const poster = (app: ReturnType<typeof appTerminal>, corps: string) =>
    app.request("/", {
      method: "POST",
      headers: { ...CURL, "content-type": "application/x-www-form-urlencoded" },
      body: corps,
    });

  it("tire tout de suite : roue figée, pas d'animation", async () => {
    const app = appTerminal({ rng: rngVers(12) });
    const res = await poster(app, "pari=espace&pseudo=clem");
    expect(res.status).toBe(200);
    const brut = await res.text();
    expect(brut).not.toMatch(new RegExp(`${ESC}\\[\\d+A`));
    const texte = sansAnsi(brut);
    expect(texte).toContain("Pari de clem sur Espace : GAGNÉ !");
    expect(texte).toContain("▀");
  });

  it("sans pari, donne juste la case ; avec un mauvais pari, 400", async () => {
    const app = appTerminal({ rng: rngVers(1) });
    const sansPari = sansAnsi(await (await poster(app, "")).text());
    expect(sansPari).toContain("Case 1 · rouge");
    expect(sansPari).not.toContain("pari sur");
    expect((await poster(app, "pari=lune")).status).toBe(400);
  });

  it("refuse un formulaire trop volumineux", async () => {
    const app = appTerminal({});
    expect((await poster(app, `pseudo=${"a".repeat(5000)}`)).status).toBe(413);
  });
});

describe("liens vers la roulette", () => {
  const app = creerApp({ urlPublique: BASE });

  it("l'accueil, les salles et la 404 proposent la roulette animée", async () => {
    for (const chemin of ["/", "/salle/espace", "/nulle-part"]) {
      const texte = await lire(await app.request(chemin, { headers: CURL }));
      expect(texte).toContain(`curl -sL "${BASE}/?roulette"`);
    }
  });

  it("toute URL avec « ? » est entre guillemets (sinon zsh échoue)", async () => {
    for (const chemin of ["/", "/salle/espace", "/salle/espace?oeuvre=trou-noir-2019"]) {
      const texte = await lire(await app.request(chemin, { headers: CURL }));
      expect(texte).not.toMatch(/curl -sL [^"\s]*\?/);
    }
  });
});
