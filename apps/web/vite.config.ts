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

export default defineConfig({
  appType: "mpa",
  plugins: [react(), routesSalles()],
  server: {
    port: 5173,
    proxy: { "/api": "http://localhost:3000" },
  },
  build: {
    // La 3D (three + R3F) pèse naturellement ~370 Ko gzip
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      input: { hub: "index.html", salle: "salle.html" },
    },
  },
});
