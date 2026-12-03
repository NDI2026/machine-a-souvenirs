import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["packages/*/src/**/*.test.ts", "apps/*/src/**/*.test.ts"],
    environment: "node",
    coverage: {
      provider: "v8",
      // lcov -> coverage/lcov.info, lu par SonarCloud (défi Toyota)
      reporter: ["text", "lcov"],
      reportsDirectory: "coverage",
      include: ["packages/*/src/**", "apps/server/src/**", "apps/web/src/logic/**"],
      exclude: ["**/*.test.ts", "apps/server/src/index.ts"],
    },
  },
});
