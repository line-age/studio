import { resolve } from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { loadEnv } from "vite"
import { storybookTest } from "@storybook/addon-vitest/vitest-plugin"
import { playwright } from "@vitest/browser-playwright"
import { defineConfig } from "vitest/config"

// https://vite.dev/config/
export default defineConfig(({ command, mode }) => {
  // STORE_URL and STORE_TOKEN are read here, on the server side. Store refuses a
  // request with no token. VITE_AUTH=local sends STORE_TOKEN, which
  // frontend/scripts/local-token.sh makes for the person "Local developer". The same switch
  // tells the app to ask store who this is instead of the gate.
  const env = loadEnv(mode, import.meta.dirname, "")
  const local = env.VITE_AUTH === "local" && !env.GATE_URL
  if (
    local &&
    !env.STORE_TOKEN &&
    env.VITE_DATA_SOURCE === "store" &&
    command === "serve" &&
    mode === "development"
  ) {
    throw new Error(
      "No STORE_TOKEN in frontend/.env.local. Start store, then run frontend/scripts/local-token.sh."
    )
  }
  const localToken =
    local && env.STORE_TOKEN
      ? { Authorization: `Bearer ${env.STORE_TOKEN}` }
      : undefined
  // With GATE_URL, sign-in, store, the Agent, its chats and the map scans all go
  // through the gate, which adds the signed-in person's token (plan 2026-11-21-003)
  // where one is needed. It keeps the paths as they are and sees this origin,
  // as it will behind nginx.
  const gate = env.GATE_URL
    ? Object.fromEntries(
        ["/auth", "/store", "/agent", "/chats", "/scans"].map((path) => [
          path,
          { target: env.GATE_URL },
        ])
      )
    : null
  return {
    plugins: [react(), tailwindcss()],
    build: {
      rolldownOptions: {
        treeshake: {
          moduleSideEffects: (id) =>
            /\/node_modules\/(langsmith|@langchain\/core)\//.test(id)
              ? false
              : undefined,
        },
      },
    },
    resolve: {
      alias: {
        "@": resolve(import.meta.dirname, "./src"),
      },
    },
    // Bundled before the browser tests start. Found halfway through a run
    // instead, Vite reloads the page and a story meets a second copy of
    // React ("Invalid hook call"): a fresh CI or Docker run of every story
    // failed so. A new Base UI part in src/components/ui goes here too.
    optimizeDeps: {
      include: [
        "@base-ui/react",
        ...[
          "alert-dialog",
          "button",
          "checkbox",
          "collapsible",
          "context-menu",
          "dialog",
          "input",
          "menu",
          "merge-props",
          "popover",
          "preview-card",
          "radio",
          "radio-group",
          "select",
          "separator",
          "switch",
          "toggle",
          "toggle-group",
          "tooltip",
          "use-render",
        ].map((part) => `@base-ui/react/${part}`),
        "react-day-picker",
        "sonner",
        // Found late otherwise, mid-run: Vite then reloads and a story file
        // fails at random ("did not become ready", "failed to find the
        // current suite").
        "@tanstack/react-table",
        "mapbox-gl",
        "react-map-gl/mapbox",
      ],
    },
    server: {
      proxy: gate ?? {
        // The app asks its own origin for store; this passes it on.
        // nginx.conf does the same in the container.
        "/store": {
          target: env.STORE_URL || "http://localhost:47110",
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/store/, ""),
          headers: localToken,
        },
        // The Agent service (studio/agent). It takes no token; the browser never
        // holds one. Its answers stream, so nothing here may buffer them.
        "/agent": {
          target: env.AGENT_URL || "http://127.0.0.1:47190",
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/agent/, ""),
        },
        // Map scans' tiles and their index. With no SCANS_URL there are none.
        ...(env.SCANS_URL
          ? {
              "/scans": {
                target: env.SCANS_URL,
                changeOrigin: true,
                rewrite: (path: string) => path.replace(/^\/scans/, ""),
              },
            }
          : {}),
      },
    },
    test: {
      projects: [
        {
          // The app's tests: React Testing Library in jsdom.
          extends: true,
          test: {
            name: "unit",
            environment: "jsdom",
            setupFiles: ["./src/test/setup.ts"],
            // Tests run on the sample, whatever a developer's .env.local says.
            env: { VITE_DATA_SOURCE: "fixture" },
            // A screen test renders the whole of Studio. Alone one takes
            // under a second; in `pnpm coverage`, instrumented and beside
            // every story in a browser, several take 3 to 5 s, so the
            // default 5 s failed one by chance on each run.
            testTimeout: 15_000,
            css: false,
            include: ["src/**/*.test.{ts,tsx}"],
          },
        },
        {
          // Every story, and its play function, in a real browser.
          extends: true,
          plugins: [
            storybookTest({
              configDir: resolve(import.meta.dirname, ".storybook"),
            }),
          ],
          test: {
            name: "storybook",
            // Stories run on the sample, as the unit tests do, whatever a
            // developer's .env.local or shell says.
            env: { VITE_DATA_SOURCE: "fixture" },
            browser: {
              enabled: true,
              headless: true,
              provider: playwright(),
              instances: [{ browser: "chromium" }],
            },
          },
        },
      ],
      // `pnpm coverage`: lines and branches of the app's own code. What a
      // change touches is read from this, file by file; no number is a goal.
      coverage: {
        provider: "v8",
        include: ["src/**/*.{ts,tsx}"],
        exclude: [
          "src/**/*.test.{ts,tsx}",
          "src/test/**",
          "src/components/ui/**",
          "src/styles/**",
          "src/main.tsx",
        ],
        reporter: ["text", "json-summary", "json"],
        reportsDirectory: "./coverage",
      },
    },
  }
})
