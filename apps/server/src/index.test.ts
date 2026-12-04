import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const serveur = vi.hoisted(() => ({
  options: null as null | { port: number },
  pret: null as null | ((info: { port: number }) => void),
  instance: {} as Record<string, unknown>,
}));
vi.mock("@hono/node-server", () => ({
  serve: (options: { port: number }, pret: (info: { port: number }) => void) => {
    serveur.options = options;
    serveur.pret = pret;
    return serveur.instance;
  },
}));
vi.mock("@hono/node-server/serve-static", () => ({
  serveStatic: (options: { root: string }) => ({ statique: options.root }),
}));
const app = vi.hoisted(() => ({ fetch: () => new Response(), use: vi.fn() }));
vi.mock("./app", () => ({ creerApp: () => app }));

type Signal = "SIGTERM" | "SIGINT";
let signaux: Partial<Record<Signal, () => void>>;

/** Charge le point d'entrée du serveur, avec cet environnement. */
async function demarrer(env: Record<string, string | undefined> = {}) {
  for (const [cle, valeur] of Object.entries(env)) vi.stubEnv(cle, valeur);
  vi.resetModules();
  await import("./index");
}

beforeEach(() => {
  signaux = {};
  serveur.instance = { close: vi.fn(), requestTimeout: 0, headersTimeout: 0 };
  app.use.mockReset();
  vi.spyOn(process, "once").mockImplementation(((signal: Signal, rappel: () => void) => {
    signaux[signal] = rappel;
    return process;
  }) as typeof process.once);
  vi.spyOn(console, "log").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("démarrage du serveur", () => {
  it("écoute sur le port 3000 par défaut, et l'annonce", async () => {
    await demarrer({ PORT: undefined, NODE_ENV: "development" });

    expect(serveur.options).toMatchObject({ port: 3000, fetch: app.fetch });
    serveur.pret!({ port: 3000 });
    expect(console.log).toHaveBeenCalledWith(expect.stringContaining("http://localhost:3000"));
    expect(app.use).not.toHaveBeenCalled();
  });

  it("prend le port donné par l'hébergeur (Heroku)", async () => {
    await demarrer({ PORT: "8080" });

    expect(serveur.options!.port).toBe(8080);
  });

  it("sert le build du site en production", async () => {
    await demarrer({ NODE_ENV: "production" });

    expect(app.use).toHaveBeenCalledWith("/*", {
      statique: expect.stringMatching(/web[/\\]dist[/\\]?$/),
    });
  });

  it("sert le build depuis « . » quand on lance le serveur depuis le dossier du build", async () => {
    vi.spyOn(process, "cwd").mockReturnValue(
      fileURLToPath(new URL("../../web/dist/", import.meta.url)),
    );
    await demarrer({ NODE_ENV: "production" });

    expect(app.use).toHaveBeenCalledWith("/*", { statique: "." });
  });

  it("coupe les requêtes trop lentes (slowloris)", async () => {
    await demarrer();

    expect(serveur.instance).toMatchObject({ headersTimeout: 10_000, requestTimeout: 15_000 });
  });

  it("laisse les délais tranquilles sur un serveur qui n'en a pas (HTTP/2)", async () => {
    serveur.instance = { close: vi.fn() };
    await demarrer();

    expect(serveur.instance).not.toHaveProperty("requestTimeout");
  });

  it.each(["SIGTERM", "SIGINT"] as const)(
    "s'arrête proprement sur %s, et de force après 10 s",
    async (signal) => {
      vi.useFakeTimers();
      const sortie = vi.spyOn(process, "exit").mockImplementation((() => undefined) as never);
      await demarrer();

      signaux[signal]!();

      expect(console.log).toHaveBeenCalledWith(`${signal} reçu : arrêt du serveur…`);
      const fermer = serveur.instance.close as ReturnType<typeof vi.fn>;
      fermer.mock.calls[0]![0]();
      expect(sortie).toHaveBeenLastCalledWith(0);
      vi.advanceTimersByTime(10_000);
      expect(sortie).toHaveBeenLastCalledWith(1);
    },
  );
});

describe("lancement en production (npm start)", () => {
  it("force NODE_ENV=production avant de charger le serveur", async () => {
    vi.doMock("./index", () => ({}));
    vi.stubEnv("NODE_ENV", "development");
    vi.resetModules();

    await import("./start");

    expect(process.env.NODE_ENV).toBe("production");
    vi.doUnmock("./index");
  });
});
