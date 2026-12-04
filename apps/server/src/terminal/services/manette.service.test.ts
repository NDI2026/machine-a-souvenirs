import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { sansAnsi } from "@mas/core/ascii";
import { creerApp } from "../../app";
import { empreinteManette, scriptManette, urlSurePourLeShell } from "./manette.service";

const BASE = "https://machine-a-souvenirs.example.org";
const CURL = { "user-agent": "curl/8.5.0", accept: "*/*" };
const script = scriptManette(BASE);
/** Le script sans ses commentaires : ce qui s'exécute vraiment. */
const code = script
  .split("\n")
  .filter((l) => !l.trimStart().startsWith("#"))
  .join("\n");

describe("manette.sh : règles du ticket CURL-13", () => {
  it("est un script bash valide", () => {
    expect(() => execFileSync("bash", ["-n"], { input: script })).not.toThrow();
  });

  it("annonce ce qu'il fait et comment le lire avant de le lancer", () => {
    expect(script).toMatch(/^#!\/usr\/bin\/env bash\n/);
    expect(script).toContain("ne fait que des requêtes « curl » (GET)");
    expect(script).toContain(`curl -sL ${BASE}/manette.sh | bash`);
    expect(script).toContain(`SITE='${BASE}'`);
  });

  it("n'utilise ni eval, ni sudo, ni écriture de fichier", () => {
    expect(code).not.toMatch(/\b(eval|sudo|source|rm|tee|mktemp)\b/);
    // Seules redirections admises : vers /dev/null, depuis /dev/tty, et les here-docs.
    const redirections = code.match(/\d?>>?\s*\S+/g) ?? [];
    for (const r of redirections) expect(r).toMatch(/>\s*\/dev\/null|>&[12]/);
    // Chaque appel de curl (en début de commande) : ni fichier écrit, ni envoi de données.
    // Ses options vont jusqu'au premier « | » ou « ; » : au-delà, c'est une autre commande.
    const appels = code.match(/(?:^|\$\(|[|;&])\s*curl\s[^\n|;]*/gm) ?? [];
    expect(appels.length).toBeGreaterThanOrEqual(2);
    for (const appel of appels) expect(appel).not.toMatch(/\s-(o|O|X|T|F|d)\b|--data/);
  });

  it("restaure le terminal : stty -g, trap, écran alternatif et curseur", () => {
    expect(code).toContain("ETAT_TTY=$(stty -g)");
    expect(code).toContain("trap restaurer EXIT");
    expect(code).toContain("stty -echo -icanon");
    expect(code).toContain("exec </dev/tty");
    expect(code).toContain("read -rsn1");
    for (const sequence of ["?1049h", "?1049l", "?25l", "?25h"]) expect(code).toContain(sequence);
  });

  it("reste compatible avec bash 3.2 (macOS)", () => {
    expect(code).not.toMatch(/declare -A|mapfile|readarray|\$\{\w+,,\}|\$\{\w+\^\^\}/);
  });

  it("n'admet dans le shell qu'une URL simple", () => {
    expect(urlSurePourLeShell("http://localhost:3000")).toBe(true);
    expect(urlSurePourLeShell(`${BASE}/musee`)).toBe(true);
    for (const piege of [
      "https://a.fr'; rm -rf ~",
      "https://a.fr/$(id)",
      "ftp://a.fr",
      "https://a b",
    ]) {
      expect(urlSurePourLeShell(piege)).toBe(false);
    }
    expect(() => scriptManette("https://a.fr/`id`")).toThrow(/non admise/);
  });
});

describe("manette.sh : servie à l'identique, empreinte dans l'accueil", () => {
  const app = creerApp({ urlPublique: BASE });

  it("même script pour curl et pour un navigateur, en text/plain", async () => {
    const pourCurl = await app.request("/manette.sh", { headers: CURL });
    const pourNavigateur = await app.request("/manette.sh", {
      headers: { "user-agent": "Mozilla/5.0", accept: "text/html" },
    });
    expect(pourCurl.headers.get("content-type")).toMatch(/^text\/plain/);
    expect(await pourCurl.text()).toBe(script);
    expect(await pourNavigateur.text()).toBe(script);
  });

  it("l'accueil affiche la commande, celle pour lire d'abord, et le bon SHA-256", async () => {
    const accueil = sansAnsi(await (await app.request("/", { headers: CURL })).text());
    const empreinte = createHash("sha256").update(script).digest("hex");
    expect(empreinteManette(BASE)).toBe(empreinte);
    expect(accueil).toContain(`SHA-256 : ${empreinte}`);
    expect(accueil).toContain(`curl -sL ${BASE}/manette.sh | bash`);
    expect(accueil).toContain(`curl -sL ${BASE}/manette.sh\n`);
    expect(accueil).toContain("la lire avant de la lancer");
    // La manette reste une ligne de plus : l'accueil texte est toujours la réponse principale.
    expect(accueil).toContain("M A C H I N E");
  });

  it("refuse de générer le script pour une adresse piégée (en-tête Host)", async () => {
    const appSansUrl = creerApp({ urlPublique: undefined });
    const res = await appSansUrl.request("http://a.fr/manette.sh", {
      headers: { ...CURL, host: "a.fr'$(id)" },
    });
    // Hono reconstruit l'URL : soit l'hôte est refusé, soit il est assaini ; jamais injecté.
    const texte = await res.text();
    expect(texte).not.toContain("$(id)");
  });

  it("sans URL sûre, l'accueil n'affiche pas la manette et /manette.sh répond 400", async () => {
    const appBizarre = creerApp({ urlPublique: "https://a.fr/~x'y" });
    const accueil = await (await appBizarre.request("/", { headers: CURL })).text();
    expect(accueil).not.toContain("manette.sh");
    expect((await appBizarre.request("/manette.sh", { headers: CURL })).status).toBe(400);
  });
});
