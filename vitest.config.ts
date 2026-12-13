import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  esbuild: {
    jsx: "automatic",
  },
  test: {
    globals: true,
    environment: "node",
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    exclude: ["**/*.integration.test.ts", "node_modules/**"],
    coverage: {
      provider: "v8",
      // The CI summary step reads the report, so it must exist when a test fails too.
      reportOnFailure: true,
      reporter: ["text", "json", "json-summary", "html"],
      reportsDirectory: "./coverage",
      // CI fails when a change lowers coverage below the level of 2026-12-11 (#215).
      // Raise these when coverage goes up.
      thresholds: { statements: 92, branches: 94, functions: 90, lines: 92 },
      // Only the app code counts: scripts/ and prisma/ are one-off tools, and a local .gemini/ or .next/ must not move the number.
      include: ["src/**"],
      exclude: [
        "node_modules/**",
        ".next/**",
        "**/*.test.ts",
        "**/*.test.tsx",
        "**/*.config.*",
      ],
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
