import { defineConfig } from "vite";

export default defineConfig({
  appType: "mpa",
  base: "/",
  build: {
    manifest: ".vite/manifest-lite.json",
    outDir: "dist",
    emptyOutDir: false,
    assetsDir: "assets-lite",
    rollupOptions: {
      input: {
        hubLite: "hub-lite.html",
        salleLite: "salle-lite.html",
      },
    },
  },
});
