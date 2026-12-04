import { afterEach, describe, expect, it, vi } from "vitest";
import type { Plugin, UserConfig } from "vite";
import config from "../vite.config";
import configLite from "../vite.lite.config";

type Requete = { url?: string; headers: Record<string, string> };
type Middleware = (req: Requete, res: Reponse, next: () => void) => unknown;

/** Réponse Node simulée : on relève tout ce que le middleware écrit. */
class Reponse {
  statusCode = 200;
  entetes: Record<string, string> = {};
  morceaux: string[] = [];
  fini = false;
  #fermeture: (() => void) | undefined;
  on(evenement: string, rappel: () => void) {
    if (evenement === "close") this.#fermeture = rappel;
  }
  fermer() {
    this.#fermeture?.();
  }
  setHeader(nom: string, valeur: string) {
    this.entetes[nom] = valeur;
  }
  write(morceau: Uint8Array) {
    this.morceaux.push(new TextDecoder().decode(morceau));
  }
  end(texte?: string) {
    if (texte) this.morceaux.push(texte);
    this.fini = true;
  }
}

/** Le middleware que le plugin `nom` ajoute au serveur de dev de Vite. */
function middleware(nom: string): Middleware {
  const plugin = (config as UserConfig)
    .plugins!.flat()
    .find((p) => (p as Plugin | null)?.name === nom) as Plugin;
  let ajoute: Middleware | undefined;
  const serveur = { middlewares: { use: (fn: Middleware) => (ajoute = fn) } };
  (plugin.configureServer as (s: unknown) => void)(serveur);
  return ajoute!;
}

afterEach(() => vi.unstubAllGlobals());

describe("config Vite", () => {
  it("construit les deux pages du site et relaie /api au serveur Hono", () => {
    const c = config as UserConfig;

    expect(c.build!.rollupOptions!.input).toEqual({ hub: "index.html", salle: "salle.html" });
    expect(c.server!.proxy).toEqual({ "/api": "http://localhost:3000" });
  });

  it("construit les pages légères EROOM à part, sans effacer le build principal", () => {
    const c = configLite as UserConfig;

    expect(c.build!.rollupOptions!.input).toEqual({
      hubLite: "hub-lite.html",
      salleLite: "salle-lite.html",
    });
    expect(c.build).toMatchObject({ emptyOutDir: false, manifest: ".vite/manifest-lite.json" });
  });

  describe("routes des salles (dev)", () => {
    const reecrire = (url?: string) => {
      const req: Requete = { url, headers: {} };
      const next = vi.fn();
      middleware("routes-salles")(req, new Reponse(), next);
      expect(next).toHaveBeenCalledOnce();
      return req.url;
    };

    it.each([
      ["/salle/espace", "/salle.html"],
      ["/salle/zero/", "/salle.html"],
      ["/salle/espace?oeuvre=2", "/salle.html?oeuvre=2"],
      ["/salle/../secret", "/salle/../secret"],
      ["/", "/"],
      [undefined, undefined],
    ])("%s → %s", (url, attendu) => {
      expect(reecrire(url)).toBe(attendu);
    });
  });

  describe("version terminal (dev)", () => {
    const relayer = async (req: Requete, res = new Reponse()) => {
      const next = vi.fn();
      await middleware("version-terminal")(req, res, next);
      return { res, next };
    };
    const curl = (url?: string, accept = "*/*"): Requete => ({
      url,
      headers: { "user-agent": "curl/8.5.0", accept },
    });

    it.each([
      ["un navigateur", { url: "/", headers: { "user-agent": "Mozilla/5.0" } }],
      ["curl qui demande du HTML", curl("/", "text/html")],
      ["un module de Vite", curl("/@vite/client")],
      ["un fichier source", curl("/src/main-hub.tsx")],
      ["un fichier statique", curl("/oeuvres/a.webp?v=2")],
      ["une requête sans en-têtes", { headers: {} }],
    ])("laisse Vite répondre à %s", async (_cas, req) => {
      vi.stubGlobal("fetch", vi.fn());

      const { next } = await relayer(req);

      expect(next).toHaveBeenCalledOnce();
      expect(fetch).not.toHaveBeenCalled();
    });

    it("relaie curl au serveur Hono, en flux, avec ses en-têtes", async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn(
          async () =>
            new Response(new Blob(["Bienvenue\n", "au musée\n"]).stream(), {
              status: 200,
              headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
            }),
        ),
      );

      const { res, next } = await relayer(curl("/salle/espace"));

      expect(next).not.toHaveBeenCalled();
      expect(fetch).toHaveBeenCalledWith("http://localhost:3000/salle/espace", {
        headers: { "user-agent": "curl/8.5.0", accept: "*/*" },
        signal: expect.any(AbortSignal),
      });
      expect(res.entetes).toEqual({
        "content-type": "text/plain; charset=utf-8",
        "cache-control": "no-store",
      });
      expect(res.morceaux.join("")).toBe("Bienvenue\nau musée\n");
      expect(res.fini).toBe(true);
    });

    it("répond en texte brut quand le serveur ne précise rien, même sans corps", async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => new Response(null, { status: 204 })),
      );

      const { res } = await relayer(curl("/vide"));

      expect(res.statusCode).toBe(204);
      expect(res.entetes["content-type"]).toBe("text/plain");
      expect(res.fini).toBe(true);
    });

    it("explique quoi faire quand le serveur Hono ne répond pas", async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => Promise.reject(new TypeError("refusé"))),
      );

      const { res } = await relayer(curl("/"));

      expect(res.statusCode).toBe(502);
      expect(res.morceaux.join("")).toContain("lancez « npm run dev »");
    });

    it("abandonne en silence si curl a raccroché", async () => {
      const res = new Reponse();
      vi.stubGlobal(
        "fetch",
        vi.fn(async (_url: string, init: RequestInit) => {
          res.fermer();
          expect(init.signal!.aborted).toBe(true);
          throw new DOMException("abandon", "AbortError");
        }),
      );

      await relayer(curl("/"), res);

      expect(res.statusCode).toBe(200);
      expect(res.fini).toBe(false);
    });
  });
});
