import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

/** En dev : /salle/<id> sert salle.html (en prod, c'est le serveur Hono qui le fait). */
function routesSalles(): Plugin {
  return {
    name: "routes-salles",
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        const url = req.url ?? "";
        if (/^\/salle\/[a-z0-9-]+\/?(\?.*)?$/.test(url)) {
          req.url = "/salle.html" + (url.includes("?") ? url.slice(url.indexOf("?")) : "");
        }
        next();
      });
    },
  };
}

const SERVEUR = "http://localhost:3000";
/** Même règle que le middleware du serveur (apps/server/src/terminal/middlewares). */
const CLIENT_TERMINAL = /^(curl|wget|httpie|xh)\//i;

/**
 * En dev : les requêtes de curl, wget… sur les pages sont relayées au serveur Hono,
 * qui répond la version terminal. Les navigateurs, eux, restent sur Vite.
 * (En prod, inutile : c'est directement le serveur Hono qui répond.)
 */
function versionTerminal(): Plugin {
  return {
    name: "version-terminal",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const userAgent = req.headers["user-agent"] ?? "";
        const accept = req.headers.accept ?? "";
        const url = req.url ?? "";
        const fichier = /^\/(?:@|src\/|node_modules\/)/.test(url) || /\.\w+(?:\?|$)/.test(url);
        if (!CLIENT_TERMINAL.test(userAgent) || accept.includes("text/html") || fichier) {
          return next();
        }
        const controller = new AbortController();
        res.on("close", () => controller.abort());
        try {
          const reponse = await fetch(SERVEUR + req.url, {
            headers: { "user-agent": userAgent, accept },
            signal: controller.signal,
          });
          res.statusCode = reponse.status;
          for (const header of [
            "content-type",
            "cache-control",
            "x-accel-buffering",
            "content-encoding",
            "vary",
          ]) {
            const valeur = reponse.headers.get(header);
            if (valeur) res.setHeader(header, valeur);
          }
          if (!reponse.headers.has("content-type")) {
            res.setHeader("content-type", "text/plain");
          }
          if (!reponse.body) {
            res.end();
            return;
          }
          const reader = reponse.body.getReader();
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            res.write(value);
          }
          res.end();
        } catch {
          if (controller.signal.aborted) return;
          res.statusCode = 502;
          res.setHeader("content-type", "text/plain; charset=utf-8");
          res.end(
            "Serveur Hono injoignable sur le port 3000 : lancez « npm run dev » à la racine.\n",
          );
        }
      });
    },
  };
}

export default defineConfig({
  appType: "mpa",
  // versionTerminal en premier : il doit voir les requêtes avant la réécriture de /salle/<id>
  plugins: [versionTerminal(), react(), routesSalles()],
  server: {
    port: 5173,
    proxy: { "/api": SERVEUR },
  },
  build: {
    manifest: true,
    // La 3D (three + R3F) pèse naturellement ~370 Ko gzip
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      input: {
        hub: "index.html",
        salle: "salle.html",
      },
    },
  },
});
