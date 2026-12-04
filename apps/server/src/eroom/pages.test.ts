import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { Hono } from "hono";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FORMATER_POIDS_JS, SEUIL_EROOM_OCTETS } from "@mas/core";
import { LIMITES_PAR_DEFAUT } from "../models";
import { creerSessionService } from "../services/session.service";
import { museeService, type MuseeService } from "../services/musee.service";
import { ajouterPagesEroom } from "./pages";

describe("pages EROOM", () => {
  it("descend de T0 à T8 selon les mesures et maintient le seuil ASCII", async () => {
    const dossier = mkdtempSync(join(tmpdir(), "eroom-pages-"));
    try {
      const salles = Object.fromEntries(
        museeService.listerSalles().map((salle) => [salle.id, { T0: 100_000, T1: 30_000 }]),
      );
      writeFileSync(
        join(dossier, "eroom-manifest.json"),
        JSON.stringify({ hub: { T0: 100_000, T1: 30_000 }, salle: salles }),
      );
      for (const fichier of ["index.html", "hub-lite.html", "salle.html", "salle-lite.html"]) {
        writeFileSync(
          join(dossier, fichier),
          `<!doctype html><html lang="fr"><body data-template="${fichier}"></body></html>`,
        );
      }

      const sessions = creerSessionService({
        sessions: new Map(),
        genererId: () => "eroom-test",
        maintenant: Date.now,
        limites: { ...LIMITES_PAR_DEFAUT },
      });
      const app = new Hono();
      ajouterPagesEroom(app, sessions, museeService, dossier);

      const premiere = await app.request("/");
      expect(premiere.status).toBe(200);
      const cookieHeader = premiere.headers.get("set-cookie");
      if (!cookieHeader) throw new Error("La session EROOM n'a pas émis de cookie.");
      const cookie = cookieHeader.split(";")[0];
      if (!cookie) throw new Error("Le cookie de session EROOM est vide.");
      expect(cookie).toMatch(/^sid=eroom-test/);
      expect(await premiere.text()).toContain('data-eroom-palier="T0"');
      let poidsPrecedent = 100_000;
      sessions.mesurerEroom("eroom-test", poidsPrecedent);

      const parcours = [
        ["/salle/zero", "T1"],
        ["/memoire", "T2"],
        ["/salle/planete", "T3"],
        ["/salle/espace", "T4"],
        ["/salle/mobilite", "T5"],
        ["/salle/numerique", "T6"],
        ["/salle/societe", "T7"],
        ["/salle/loisirs", "T8"],
      ] as const;

      for (const [url, palier] of parcours) {
        const response = await app.request(url, { headers: { cookie } });
        expect(response.status).toBe(200);
        const buffer = Buffer.from(await response.arrayBuffer());
        const html =
          response.headers.get("content-encoding") === "gzip"
            ? gunzipSync(buffer).toString("utf8")
            : buffer.toString("utf8");
        expect(html).toContain(`data-eroom-palier="${palier}"`);
        if (palier !== "T1") {
          // Sans icône déclarée, le navigateur demande /favicon.ico et reçoit une 404.
          expect(html).toContain('<link rel="icon" href="/favicon.svg"');
        }
        const poidsCourant = palier === "T1" ? 30_000 : buffer.byteLength;
        expect(poidsCourant).toBeLessThanOrEqual(
          Math.max((2 / 3) * poidsPrecedent, SEUIL_EROOM_OCTETS),
        );
        if (palier === "T8") {
          expect(poidsCourant).toBeLessThanOrEqual(SEUIL_EROOM_OCTETS);
          expect(html).toContain("<pre>");
          expect(html).not.toContain("\u001b");
        }
        sessions.mesurerEroom("eroom-test", poidsCourant);
        poidsPrecedent = poidsCourant;
      }

      const sallesT8 = await Promise.all(
        museeService
          .listerSalles()
          .map((salle) => app.request(`/salle/${salle.id}`, { headers: { cookie } })),
      );
      expect(sallesT8.every((response) => response.status === 200)).toBe(true);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });

  describe("poids retenu pour une page", () => {
    const SALLES = Object.fromEntries(
      museeService.listerSalles().map((salle) => [salle.id, { T0: 3_500_000, T1: 135_000 }]),
    );
    // Les gabarits T0/T1 sont relus à chaque requête : le dossier vit jusqu'à la fin du test.
    const dossiers: string[] = [];
    afterEach(() => {
      for (const dossier of dossiers.splice(0)) rmSync(dossier, { recursive: true, force: true });
    });

    function monterParcours() {
      const dossier = mkdtempSync(join(tmpdir(), "eroom-poids-"));
      dossiers.push(dossier);
      writeFileSync(
        join(dossier, "eroom-manifest.json"),
        JSON.stringify({ hub: { T0: 4_700_000, T1: 133_000 }, salle: SALLES }),
      );
      for (const fichier of ["index.html", "hub-lite.html", "salle.html", "salle-lite.html"]) {
        writeFileSync(
          join(dossier, fichier),
          '<!doctype html><html lang="fr"><body></body></html>',
        );
      }
      const sessions = creerSessionService({
        sessions: new Map(),
        genererId: () => "eroom-poids",
        maintenant: Date.now,
        limites: { ...LIMITES_PAR_DEFAUT },
      });
      const app = new Hono();
      ajouterPagesEroom(app, sessions, museeService, dossier);
      return { app, sessions, cookie: "sid=eroom-poids" };
    }

    it("numérote chaque page servie dans son HTML", async () => {
      const { app, cookie } = monterParcours();
      const hub = await (await app.request("/")).text();
      expect(hub).toContain('data-eroom-palier="T0" data-eroom-numero="1"');
      const salle = await (await app.request("/salle/zero", { headers: { cookie } })).text();
      expect(salle).toContain('data-eroom-palier="T1" data-eroom-numero="2"');
      const memoire = gunzipSync(
        Buffer.from(await (await app.request("/memoire", { headers: { cookie } })).arrayBuffer()),
      ).toString("utf8");
      expect(memoire).toContain('data-eroom-numero="3"');
      // Le script de mesure de la page renvoie ce numéro avec le poids.
      expect(memoire).toContain("dataset.eroomNumero");
      // Même format de poids que les jauges T0/T1 : hub (4,7 Mo) + salle (133 Ko) closes.
      expect(memoire).toContain('data-precedent="4835000">4,6 Mo</span>');
      expect(memoire).toContain(`const fmt=${FORMATER_POIDS_JS};`);
    });

    it("compte une page quittée avant la fin de ses téléchargements pour ses ressources nécessaires", async () => {
      const { app, sessions, cookie } = monterParcours();
      await app.request("/");
      // Clic pendant le téléchargement de la scène : la page n'a vu passer que 550 Ko.
      expect(sessions.mesurerEroom("eroom-poids", 550_000, 1)?.dernierPoids).toBe(4_700_000);
      await app.request("/salle/zero", { headers: { cookie } });
      expect(sessions.lireEroom("eroom-poids")).toMatchObject({ poidsTotal: 4_700_000, pages: 1 });
    });

    it("compte une page quittée sans mesure (balise perdue) avant de choisir la suivante", async () => {
      const { app, sessions, cookie } = monterParcours();
      await app.request("/");
      const salle = await (await app.request("/salle/zero", { headers: { cookie } })).text();

      expect(salle).toContain('data-eroom-palier="T1"');
      expect(sessions.lireEroom("eroom-poids")).toMatchObject({
        dernierPoids: 4_700_000,
        poidsTotal: 4_700_000,
        pages: 1,
      });
      // La balise tardive de la rotonde arrive après coup : elle ne compte pas deux fois.
      expect(sessions.mesurerEroom("eroom-poids", 4_400_000, 1)?.pages).toBe(1);
    });
  });

  describe("pages en erreur", () => {
    /** Monte les pages EROOM sur un dossier de build minimal, avec ce manifeste et ce musée. */
    function monter(manifeste: unknown, musee: MuseeService = museeService) {
      const dossier = mkdtempSync(join(tmpdir(), "eroom-erreurs-"));
      writeFileSync(join(dossier, "eroom-manifest.json"), JSON.stringify(manifeste));
      for (const fichier of ["index.html", "hub-lite.html", "salle.html", "salle-lite.html"]) {
        writeFileSync(join(dossier, fichier), "<!doctype html><html><body></body></html>");
      }
      const sessions = creerSessionService({
        sessions: new Map(),
        genererId: () => "eroom-erreur",
        maintenant: Date.now,
        limites: { ...LIMITES_PAR_DEFAUT },
      });
      const app = new Hono();
      ajouterPagesEroom(app, sessions, musee, dossier);
      rmSync(dossier, { recursive: true, force: true }); // tout est lu au montage
      return app;
    }

    it("répond 404 pour une salle inconnue", async () => {
      const app = monter({ hub: { T0: 1, T1: 1 }, salle: {} });

      const reponse = await app.request("/salle/atlantide");

      expect(reponse.status).toBe(404);
    });

    it("refuse de servir une salle absente du manifeste de build", async () => {
      const app = monter({ hub: { T0: 1, T1: 1 }, salle: {} });

      const reponse = await app.request("/salle/espace");

      expect(reponse.status).toBe(500);
      expect(await reponse.text()).toBe("Manifeste EROOM manquant pour cette page.");
    });

    it("refuse une salle dont même la version ASCII dépasserait le seuil", async () => {
      vi.spyOn(console, "error").mockImplementation(() => undefined);
      // un texte qui ne se compresse pas : chaque ligne est différente
      const pave = Array.from(
        { length: 4000 },
        (_, i) => `${i * 7919} ${(i * 104_729).toString(36)}`,
      ).join(" ");
      const lourd: MuseeService = {
        ...museeService,
        oeuvresDeSalle: (id) =>
          museeService.oeuvresDeSalle(id).map((oeuvre) => ({ ...oeuvre, description: pave })),
      };
      const app = monter({ hub: { T0: 1, T1: 1 }, salle: { espace: { T0: 1, T1: 1 } } }, lourd);

      const reponse = await app.request("/salle/espace");

      expect(reponse.status).toBe(500);
      expect(await reponse.text()).toBe("La page ASCII dépasse le seuil EROOM configuré.");
      expect(console.error).toHaveBeenCalledWith(expect.stringContaining("T8 dépasse le seuil"));
    });
  });
});
