import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { SEUIL_EROOM_OCTETS } from "@mas/core";
import { LIMITES_PAR_DEFAUT } from "../models";
import { creerSessionService } from "../services/session.service";
import { museeService } from "../services/musee.service";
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
        const poidsCourant =
          palier === "T1" ? 30_000 : buffer.byteLength;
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
});
