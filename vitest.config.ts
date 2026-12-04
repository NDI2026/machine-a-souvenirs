import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "node",
          include: [
            "packages/*/src/**/*.test.ts",
            "apps/*/src/**/*.test.ts",
            "MCP/src/**/*.test.ts",
          ],
          environment: "node",
        },
      },
      {
        // Composants React de l'interface web : rendus dans un DOM simulé (jsdom)
        extends: true,
        test: {
          name: "web",
          include: ["apps/web/src/**/*.test.tsx"],
          environment: "jsdom",
          setupFiles: ["apps/web/src/test/setup.ts"],
        },
      },
      {
        // Scripts de build (scripts/*.mjs) : Sonar les compte comme du code source
        extends: true,
        test: {
          name: "scripts",
          include: ["scripts/**/*.test.mjs"],
          environment: "node",
        },
      },
    ],
    coverage: {
      provider: "v8",
      // lcov -> coverage/lcov.info, lu par SonarCloud (défi Toyota)
      reporter: ["text", "lcov"],
      reportsDirectory: "coverage",
      include: [
        "packages/*/src/**",
        "MCP/src/**",
        "apps/server/src/**",
        "apps/web/src/**/*.{ts,tsx}",
        "apps/web/vite*.config.ts",
        "scripts/*.mjs",
      ],
      // Mêmes exclusions que sonar.coverage.exclusions (justifiées dans sonar-project.properties)
      exclude: ["**/*.test.{ts,tsx,mjs}", "apps/web/src/test/**", "apps/web/src/theme/**"],
    },
  },
});
