import { resolve } from "node:path"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vitest/config"

/*
 * The unit tests alone, for mutation testing (stryker.config.json): Stryker's
 * Vitest runner cannot drive browser mode, and the rule code is reached by
 * the unit tests anyway. The same settings as vite.config.ts's `unit` project.
 */
export default defineConfig({
  plugins: [react()],
  resolve: { alias: { "@": resolve(import.meta.dirname, "./src") } },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    env: { VITE_DATA_SOURCE: "fixture" },
    testTimeout: 15_000,
    css: false,
    include: ["src/**/*.test.ts"],
    exclude: ["src/**/*.guard.test.ts"],
  },
})
