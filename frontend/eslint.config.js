import js from "@eslint/js"
import globals from "globals"
import reactHooks from "eslint-plugin-react-hooks"
import reactRefresh from "eslint-plugin-react-refresh"
import tseslint from "typescript-eslint"
import { defineConfig, globalIgnores } from "eslint/config"

export default defineConfig([
  globalIgnores([
    "dist",
    "storybook-static",
    "coverage",
    "e2e/.dist",
    "e2e/.results",
  ]),
  {
    files: ["**/*.{ts,tsx}"],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
    },
    // A disable that silences nothing is an error; each one left says why
    // (src/test/escape-hatches.guard.test.ts).
    linterOptions: {
      reportUnusedDisableDirectives: "error",
    },
    rules: {
      "react-refresh/only-export-components": "off",
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/ban-ts-comment": [
        "error",
        {
          "ts-expect-error": "allow-with-description",
          minimumDescriptionLength: 10,
        },
      ],
    },
  },
  {
    // In the app, a value that may be missing is checked, not asserted present,
    // and a type is narrowed or parsed, not asserted.
    // A test asserting on what it just set up may use `!`.
    files: ["src/**/*.{ts,tsx}"],
    // components/ui is shadcn's code, kept as shadcn writes it.
    ignores: [
      "src/**/*.test.{ts,tsx}",
      "src/**/*.stories.tsx",
      "src/test/**",
      "src/components/ui/**",
    ],
    rules: {
      "@typescript-eslint/no-non-null-assertion": "error",
      // A cast is a claim the compiler cannot check: narrow, parse (zod) or
      // keep one with its reason. `as const` is not a cast.
      "@typescript-eslint/consistent-type-assertions": [
        "error",
        { assertionStyle: "never" },
      ],
    },
  },
  {
    // Stories (frontend/AGENTS.md, "Two kinds of test"): every step of a play
    // function is awaited, and setup goes in beforeEach, never afterEach. Type
    // information is read for these files only, which keeps lint quick.
    files: ["src/**/*.stories.tsx"],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      "@typescript-eslint/no-floating-promises": "error",
      "no-restricted-syntax": [
        "error",
        {
          selector: "Property[key.name='afterEach']",
          message:
            "A story sets up in beforeEach (returning its cleanup), never afterEach.",
        },
        {
          selector: "CallExpression[callee.name='afterEach']",
          message:
            "A story sets up in beforeEach (returning its cleanup), never afterEach.",
        },
      ],
    },
  },
])
