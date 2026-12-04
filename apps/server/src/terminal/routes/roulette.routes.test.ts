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

describe("GET /roulette", () => {
  it("montre la roue, les règles et des commandes courtes, sans « ? »", async () => {
    const app = creerApp({ urlPublique: BASE });
    const res = await app.request("/roulette", { headers: CURL });
    expect(res.headers.get("content-type")).toMatch(/^text\/plain/);
    const texte = await lire(res);
    expect(texte).toContain("LA ROULETTE DES SOUVENIRS");
    expect(texte).toContain(`curl -sL ${BASE}/roulette/live`);
    expect(texte).toContain(`curl -sL ${BASE}/roulette/live/espace`);
    expect(texte).toContain(`curl -sL -d pari=espace ${BASE}/roulette`);
    expect(texte).toMatch(/▀|#|%/);
    for (const ligne of texte.split("\n").filter((l) => l.includes("curl "))) {
      expect(ligne).not.toContain("?");
    }
  });

  it("un navigateur passe son chemin (front 3D)", async () => {
    const app = creerApp({ urlPublique: BASE });
    app.get("/roulette", (c) => c.html("<html>3D</html>"));
    const res = await app.request("/roulette", { headers: { "user-agent": "Mozilla/5.0" } });
    expect(await res.text()).toBe("<html>3D</html>");
  });
});

describe("GET /roulette/live", () => {
  it("diffuse l'animation puis le résultat, curseur caché puis réaffiché", async () => {
    const app = appTerminal({ rng: rngVers(12) });
    const res = await app.request("/roulette/live", { headers: CURL });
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
    expect(texte).toContain(`curl -sL ${BASE}/salle/espace`);
  });

  it("le pari se donne dans le chemin ou en paramètre, avec un pseudo", async () => {
    const app = appTerminal({ rng: rngVers(12) });
    const gagne = await lire(await app.request("/roulette/live/espace", { headers: CURL }));
    expect(gagne).toContain("Votre pari sur Espace : GAGNÉ ! (6 chances sur 37)");
    const perdu = await lire(
      await app.request("/roulette/live?pari=PLANETE&pseudo=clem", { headers: CURL }),
    );
    expect(perdu).toContain("Pari de clem sur Planète & Énergie : perdu.");
  });

  it("la case verte reste mystérieuse", async () => {
    const app = appTerminal({ rng: rngVers(0) });
    const texte = await lire(await app.request("/roulette/live/zero", { headers: CURL }));
    expect(texte).toContain("Case 0 · verte · ● ? ? ?");
    expect(texte).toContain("1 chance sur 37");
    expect(texte).not.toContain("Archives Corrompues");
  });

  it("refuse un pari ou un pseudo invalide (400, en texte)", async () => {
    const app = appTerminal({});
    for (const chemin of ["/roulette/live/lune", "/roulette/live?pseudo=%3Cscript%3E"]) {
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
    const brut = await (await app.request("/roulette/live", { headers: CURL })).text();
    const redessins = brut.match(new RegExp(`${ESC}\\[22A`, "g"))?.length ?? 0;
    expect(redessins).toBeLessThan(10);
    expect(sansAnsi(brut.replace(SEQUENCES, ""))).toContain("Case 5 ·");
  });

  it("trop d'animations en cours : le résultat fixe, tout de suite", async () => {
    const app = appTerminal({
      rng: rngVers(3),
      limitesRoulette: { ...LIMITES_ROULETTE_PAR_DEFAUT, animationsSimultanees: 0 },
    });
    const brut = await (await app.request("/roulette/live", { headers: CURL })).text();
    expect(brut).not.toContain(`${ESC}[22A`);
    expect(sansAnsi(brut)).toContain("Case 3 ·");
  });

  it("limite les lancers par client, avec une réponse texte", async () => {
    const app = appTerminal({
      limitesRoulette: { ...LIMITES_ROULETTE_PAR_DEFAUT, debit: { max: 1, fenetreMs: 60_000 } },
    });
    expect((await app.request("/roulette/live", { headers: CURL })).status).toBe(200);
    const refus = await app.request("/roulette/live", { headers: CURL });
    expect(refus.status).toBe(429);
    expect(refus.headers.get("retry-after")).toBeTruthy();
    expect(await lire(refus)).toContain("LE CROUPIER SOUFFLE UN PEU");
  });
});

describe("POST /roulette", () => {
  const poster = (app: ReturnType<typeof appTerminal>, corps: string) =>
    app.request("/roulette", {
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

  it("l'accueil et le plan proposent la roulette animée", async () => {
    for (const chemin of ["/", "/plan"]) {
      const texte = await lire(await app.request(chemin, { headers: CURL }));
      expect(texte).toContain(`curl -sL ${BASE}/roulette/live`);
    }
  });

  it("la commande sans couleurs est entre guillemets (sinon zsh échoue sur le « ? »)", async () => {
    const texte = await lire(await app.request("/", { headers: CURL }));
    expect(texte).toContain(`curl -sL "${BASE}/?nocolor"`);
    expect(texte).not.toMatch(/curl -sL [^"\s]*\?/);
  });
});
