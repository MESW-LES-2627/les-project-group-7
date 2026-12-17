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
    // Node 25 and later define their own `localStorage`, undefined without a file, and it hides the one
    // of jsdom: 143 tests failed on Node 26. The option turns Node's off. CI runs Node 22, which has it too.
    poolOptions: { forks: { execArgv: ["--no-experimental-webstorage"] } },
    coverage: {
      provider: "v8",
      // The CI summary step reads the report, so it must exist when a test fails too.
      reportOnFailure: true,
      reporter: ["text", "json", "json-summary", "html"],
      reportsDirectory: "./coverage",
      // CI fails when a change lowers coverage below these numbers, about 1 point under the level of
      // 16 Dec 2026 (#223, after #215): 98.1 statements and lines, 96.1 branches, 95.2 functions.
      // Raise these when coverage goes up.
      thresholds: { statements: 97, branches: 95, functions: 94, lines: 97 },
      // Only the app code counts: scripts/ and prisma/ are one-off tools, and a local .gemini/ or .next/ must not move the number.
      include: ["src/**"],
      exclude: [
        "node_modules/**",
        ".next/**",
        "**/*.test.ts",
        "**/*.test.tsx",
        "**/*.config.*",
        // Only hands the auth library (Better Auth) to Next.js: nothing of ours to test, the integration tests call it.
        "src/app/api/auth/**",
      ],
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
