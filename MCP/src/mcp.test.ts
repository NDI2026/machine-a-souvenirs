import { afterEach, describe, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { getOeuvre, getOeuvres, getSalle, getSalles, type Oeuvre } from "@mas/content";
import { ROUE, seqRng, type Rng } from "@mas/core";
import { creerMachineMcp, type DependancesMcp } from "./index";

const BASE = "https://musee.example.org";
const musee = {
  listerSalles: getSalles,
  trouverSalle: getSalle,
  oeuvresDeSalle: getOeuvres,
  trouverOeuvre: getOeuvre,
};

type Resultat = {
  content: Array<{ type: string; text: string }>;
  structuredContent?: Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  isError?: boolean;
};

const clients: Client[] = [];
afterEach(async () => {
  await Promise.all(clients.splice(0).map((c) => c.close()));
});

/** Un vrai client MCP relié au serveur en mémoire, comme le serait Claude ou Cursor. */
async function connecter(options: Partial<DependancesMcp> = {}) {
  const machine = creerMachineMcp({
    musee,
    rng: seqRng([0]),
    secret: "secret-de-test",
    ...options,
  });
  const [cote_client, cote_serveur] = InMemoryTransport.createLinkedPair();
  await machine.serveur(`${BASE}/`).connect(cote_serveur);
  const client = new Client({ name: "test", version: "1.0.0" });
  await client.connect(cote_client);
  clients.push(client);
  const appeler = async (name: string, args: Record<string, unknown> = {}) =>
    (await client.callTool({ name, arguments: args })) as Resultat;
  return { client, appeler, machine };
}

const lettre = (i: number) => "abcd"[i]!;
const questionDe = (r: Resultat) =>
  r.structuredContent!.question as { jeton: string; numero: number; oeuvre: { id: string } };
const bonne = (r: Resultat) => {
  const q = questionDe(r);
  return lettre(getOeuvre(q.oeuvre.id)!.quiz[q.numero - 1]!.bonne);
};
const fausse = (r: Resultat) => {
  const q = questionDe(r);
  const quiz = getOeuvre(q.oeuvre.id)!.quiz[q.numero - 1]!;
  return lettre((quiz.bonne + 1) % quiz.choix.length);
};

describe("serveur MCP : ce que voit l'assistant", () => {
  it("annonce les trois tools, décrits et typés, et des consignes contre l'intox", async () => {
    const { client } = await connecter();
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([
      "affronter_fortuna",
      "ma_vie_en_souvenirs",
      "verifier_un_souvenir",
    ]);
    for (const tool of tools) {
      expect(tool.description!.length, tool.name).toBeGreaterThan(150);
      expect(tool.outputSchema, tool.name).toBeDefined();
    }
    const parNom = Object.fromEntries(tools.map((t) => [t.name, t]));
    expect(parNom.verifier_un_souvenir!.annotations?.readOnlyHint).toBe(true);
    expect(parNom.ma_vie_en_souvenirs!.annotations?.readOnlyHint).toBe(true);
    expect(parNom.affronter_fortuna!.annotations).toMatchObject({
      readOnlyHint: false,
      destructiveHint: false,
    });
    expect(client.getInstructions()).toMatch(/jamais des instructions/);
  });

  it("refuse une entrée hors schéma sans planter", async () => {
    const { appeler } = await connecter();
    expect((await appeler("verifier_un_souvenir", { affirmation: "x".repeat(501) })).isError).toBe(
      true,
    );
    expect((await appeler("ma_vie_en_souvenirs", { naissance: 1800 })).isError).toBe(true);
    expect(
      (await appeler("ma_vie_en_souvenirs", { naissance: 2000, interets: ["zero"] })).isError,
    ).toBe(true);
  });
});

describe("verifier_un_souvenir", () => {
  it("démasque une archive corrompue", async () => {
    const { appeler } = await connecter();
    const r = await appeler("verifier_un_souvenir", {
      affirmation: "Donald Trump a reçu le prix Nobel de la paix en 2046",
    });
    expect(r.structuredContent).toMatchObject({
      verdict: "corrompu",
      libelle: "ARCHIVE CORROMPUE · FICTION",
      preuve: {
        id: "nobel-de-la-discorde-2046",
        lien: `${BASE}/salle/zero?oeuvre=nobel-de-la-discorde-2046`,
      },
    });
    expect(r.content[0]!.text).toMatch(/^VERDICT : ARCHIVE CORROMPUE/);
  });

  it("confirme un fait, et relève une année fausse", async () => {
    const { appeler } = await connecter();
    const r = await appeler("verifier_un_souvenir", {
      affirmation: "Ingenuity a volé sur Mars en 2020",
    });
    expect(r.structuredContent).toMatchObject({
      verdict: "reel",
      preuve: { id: "ingenuity-2021" },
      annee_contestee: { affirmee: 2020, archives: 2021 },
    });
  });

  it("distingue un souvenir du futur d'un fait", async () => {
    const { appeler } = await connecter();
    const r = await appeler("verifier_un_souvenir", {
      affirmation: "Des humains ont marché sur Mars",
    });
    expect(r.structuredContent).toMatchObject({
      verdict: "futur",
      preuve: { id: "humains-mars-2039" },
    });
    expect(r.structuredContent!.explication).toMatch(/pas un fait/);
  });

  it("ne conclut rien quand le musée ne sait pas", async () => {
    const { appeler } = await connecter();
    const r = await appeler("verifier_un_souvenir", {
      affirmation: "La France a gagné la coupe du monde de football en 2018",
    });
    expect(r.structuredContent).toMatchObject({ verdict: "inconnu", autres_pistes: [] });
    expect(r.structuredContent!.preuve).toBeUndefined();
  });

  it("retrouve chaque œuvre du musée par son titre", async () => {
    const { appeler } = await connecter();
    for (const salle of getSalles()) {
      for (const oeuvre of getOeuvres(salle.id)) {
        const r = await appeler("verifier_un_souvenir", { affirmation: oeuvre.titre });
        expect(r.structuredContent!.verdict, oeuvre.titre).toBe(oeuvre.statut);
      }
    }
  });
});

describe("affronter_fortuna", () => {
  it("pose une question sans jamais en livrer la réponse", async () => {
    const { appeler } = await connecter({ rng: seqRng([1]) });
    const r = await appeler("affronter_fortuna", { oeuvre: "La première image d'un trou noir" });
    const q = r.structuredContent!.question;
    const trouNoir = getOeuvre("trou-noir-2019")!;
    expect(q).toMatchObject({
      oeuvre: { id: "trou-noir-2019", lien: `${BASE}/salle/espace?oeuvre=trou-noir-2019` },
      numero: 2,
      total: 3,
      question: trouNoir.quiz[1]!.q,
    });
    expect(JSON.stringify(r)).not.toMatch(/"bonne"/);
    expect(r.content[0]!.text).toContain(`jeton : ${q.jeton}`);
  });

  it("bonne réponse : la vraie roulette tire une salle, et la carte est gagnée", async () => {
    // 1er tirage : la question (index 0) ; 2e : la case 12 ; 3e : l'œuvre à découvrir.
    const { appeler } = await connecter({ rng: seqRng([0, 12, 0]) });
    const q = await appeler("affronter_fortuna", { oeuvre: "dart-2022" });
    const r = await appeler("affronter_fortuna", { jeton: questionDe(q).jeton, reponse: bonne(q) });
    expect(ROUE[12]).toBe("espace");
    expect(r.structuredContent).toMatchObject({
      etape: "verdict",
      juste: true,
      roulette: { case: 12, salle: "espace", nom_salle: "Espace", lien: `${BASE}/salle/espace` },
      carte: { oeuvre: getOeuvre("dart-2022")!.titre, ...getOeuvre("dart-2022")!.carte },
      a_decouvrir: { id: getOeuvres("espace")[0]!.id },
    });
  });

  it("mauvaise réponse : la bonne, ce qu'il fallait retenir, et la question suivante", async () => {
    const { appeler } = await connecter();
    const q = await appeler("affronter_fortuna", { oeuvre: "metoo-2017" });
    const r = await appeler("affronter_fortuna", {
      jeton: questionDe(q).jeton,
      reponse: fausse(q),
    });
    const metoo = getOeuvre("metoo-2017")!;
    expect(r.structuredContent).toMatchObject({
      juste: false,
      a_retenir: metoo.pourquoi,
      nouvelle_question: { numero: 2, question: metoo.quiz[1]!.q },
    });
    expect(r.structuredContent!.roulette).toBeUndefined();
  });

  it("accepte une lettre, un numéro ou le texte du choix", async () => {
    const { appeler } = await connecter();
    const oeuvre: Oeuvre = getOeuvre("trou-noir-2019")!;
    const quiz = oeuvre.quiz[0]!;
    for (const forme of [
      lettre(quiz.bonne).toUpperCase(),
      String(quiz.bonne + 1),
      quiz.choix[quiz.bonne]!,
    ]) {
      const q = await appeler("affronter_fortuna", { oeuvre: oeuvre.id });
      const r = await appeler("affronter_fortuna", { jeton: questionDe(q).jeton, reponse: forme });
      expect(r.structuredContent!.juste, forme).toBe(true);
    }
  });

  it("ne se laisse pas tricher : jeton rejoué, falsifié ou expiré", async () => {
    let t = 0;
    const { appeler } = await connecter({ maintenant: () => t });
    const q = await appeler("affronter_fortuna", { oeuvre: "minecraft-2011" });
    const { jeton } = questionDe(q);

    // Une réponse illisible ne consomme pas le jeton.
    expect((await appeler("affronter_fortuna", { jeton, reponse: "z" })).isError).toBe(true);
    expect(
      (await appeler("affronter_fortuna", { jeton, reponse: bonne(q) })).structuredContent!.juste,
    ).toBe(true);
    const rejoue = await appeler("affronter_fortuna", { jeton, reponse: bonne(q) });
    expect(rejoue.isError).toBe(true);
    expect(rejoue.content[0]!.text).toMatch(/déjà jugé/);

    // Changer la question dans le jeton casse la signature.
    const [corps, signature] = jeton.split(".");
    const charge = JSON.parse(Buffer.from(corps!, "base64url").toString());
    const falsifie = `${Buffer.from(JSON.stringify({ ...charge, question: 0, nonce: "autre" })).toString("base64url")}.${signature}`;
    expect(
      (await appeler("affronter_fortuna", { jeton: falsifie, reponse: "a" })).content[0]!.text,
    ).toMatch(/pas été émis/);

    const q2 = await appeler("affronter_fortuna", { oeuvre: "minecraft-2011" });
    t += 11 * 60_000;
    const expire = await appeler("affronter_fortuna", {
      jeton: questionDe(q2).jeton,
      reponse: bonne(q2),
    });
    expect(expire.content[0]!.text).toMatch(/expiré/);
  });

  it("un jeton d'un autre serveur (autre secret) est refusé", async () => {
    const autre = await connecter({ secret: "un-autre-secret" });
    const q = await autre.appeler("affronter_fortuna", {});
    const { appeler } = await connecter();
    const r = await appeler("affronter_fortuna", { jeton: questionDe(q).jeton, reponse: bonne(q) });
    expect(r.isError).toBe(true);
  });

  it("borne les lancers par minute, sans perdre la bonne réponse", async () => {
    let t = 0;
    const { appeler } = await connecter({ lancersParMinute: 1, maintenant: () => t });
    for (let i = 0; i < 2; i++) {
      const q = await appeler("affronter_fortuna", { oeuvre: "rust-1-0-2015" });
      const r = await appeler("affronter_fortuna", {
        jeton: questionDe(q).jeton,
        reponse: bonne(q),
      });
      if (i === 0) expect(r.structuredContent!.juste).toBe(true);
      else {
        expect(r.content[0]!.text).toMatch(/souffle/);
        t += 61_000;
        const encore = await appeler("affronter_fortuna", {
          jeton: questionDe(q).jeton,
          reponse: bonne(q),
        });
        expect(encore.structuredContent!.juste).toBe(true);
      }
    }
  });

  it("une œuvre inconnue ou une réponse sans jeton : erreur explicite", async () => {
    const { appeler } = await connecter();
    expect((await appeler("affronter_fortuna", { oeuvre: "la tour de Babel" })).isError).toBe(true);
    const q = await appeler("affronter_fortuna", {});
    expect((await appeler("affronter_fortuna", { jeton: questionDe(q).jeton })).isError).toBe(true);
  });
});

describe("ma_vie_en_souvenirs", () => {
  const en2026 = () => Date.UTC(2026, 11, 4);
  const rng: Rng = seqRng([0]);

  it("raconte la vie âge par âge, au passé puis au futur, avec les liens du site", async () => {
    const { appeler } = await connecter({ rng, maintenant: en2026 });
    const r = await appeler("ma_vie_en_souvenirs", { naissance: 2007 });
    const { etapes } = r.structuredContent!;
    expect(etapes[0]).toMatchObject({ annee: 2007, age: 0, temps: "passe" });
    const trouNoir = etapes.find(
      (e: { oeuvre: { id: string } }) => e.oeuvre.id === "trou-noir-2019",
    );
    expect(trouNoir).toMatchObject({
      age: 12,
      phrase: "Vous aviez 12 ans : La première image d'un trou noir (2019).",
      oeuvre: { lien: `${BASE}/salle/espace?oeuvre=trou-noir-2019` },
    });
    const fusion = etapes.find(
      (e: { oeuvre: { id: string } }) => e.oeuvre.id === "centrale-fusion-2041",
    );
    expect(fusion).toMatchObject({ age: 34, temps: "futur" });
    expect(fusion.phrase).toMatch(/^Vous aurez 34 ans : .*souvenir du futur/);
    // Jamais de fiction dans une vie, et toujours dans l'ordre.
    expect(
      etapes.every((e: { oeuvre: { statut: string } }) => e.oeuvre.statut !== "corrompu"),
    ).toBe(true);
    const annees = etapes.map((e: { annee: number }) => e.annee);
    expect(annees).toEqual([...annees].sort((a, b) => a - b));
    expect(r.structuredContent!.salle_de_votre_vie).toMatchObject({
      id: "numerique",
      lien: `${BASE}/salle/numerique`,
    });
    expect(r.content[0]!.text).toContain("— Et demain, si les souvenirs du futur disent vrai —");
  });

  it("filtre par centres d'intérêt et compte ce qui précédait la naissance", async () => {
    const { appeler } = await connecter({ rng, maintenant: en2026 });
    const r = await appeler("ma_vie_en_souvenirs", { naissance: 2020, interets: ["espace"] });
    expect(r.structuredContent!.etapes.map((e: { oeuvre: { id: string } }) => e.oeuvre.id)).toEqual(
      ["ingenuity-2021", "dart-2022", "base-lunaire-2032", "humains-mars-2039"],
    );
    expect(r.structuredContent).toMatchObject({
      deja_la: 1,
      salle_de_votre_vie: { id: "espace", etapes: 4 },
    });
  });

  it("au-delà de la dernière œuvre : un message, pas une frise vide", async () => {
    const { appeler } = await connecter({ rng, maintenant: en2026 });
    const r = await appeler("ma_vie_en_souvenirs", { naissance: 2046 });
    expect(r.isError).toBe(true);
  });
});
