import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // Next.js enforces server-only in the app build; tests run server code directly.
      "server-only": fileURLToPath(new URL("./node_modules/server-only/empty.js", import.meta.url)),
    },
  },
  test: {
    // Domain logic is framework-free (CLAUDE.md §15), so tests run in plain Node.
    environment: "node",
    include: ["src/**/*.test.ts", "workers/**/*.test.ts", "scripts/**/*.test.mjs"],
    passWithNoTests: true,
  },
});
