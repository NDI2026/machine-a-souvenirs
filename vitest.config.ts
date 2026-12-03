import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "node",
          include: ["packages/*/src/**/*.test.ts", "apps/*/src/**/*.test.ts"],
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
    ],
    coverage: {
      provider: "v8",
      // lcov -> coverage/lcov.info, lu par SonarCloud (défi Toyota)
      reporter: ["text", "lcov"],
      reportsDirectory: "coverage",
      include: ["packages/*/src/**", "apps/server/src/**", "apps/web/src/**/*.{ts,tsx}"],
      // Mêmes exclusions que sonar.coverage.exclusions (justifiées dans sonar-project.properties)
      exclude: [
        "**/*.test.{ts,tsx}",
        "apps/web/src/test/**",
        "apps/server/src/index.ts",
        "apps/web/src/main-*.tsx",
        "apps/web/src/theme/**",
        "apps/web/src/scenes/Hub.tsx",
        "apps/web/src/scenes/RoomScene.tsx",
      ],
    },
  },
});
