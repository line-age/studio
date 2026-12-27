import { readdirSync, readFileSync } from "node:fs"
import { join, relative, resolve } from "node:path"
import { expect, it } from "vitest"

/*
 * The guides people and coding agents work from stay true and short, in all
 * three parts of the repo:
 * - They state rules plainly (the checks plan, R10): a rule says when it
 *   applies and why. Capitals that shout (IMPORTANT, MUST, NEVER...) and
 *   "double-check your work" stand in for that and are left out.
 * - A file or folder they name exists. A guide that names a deleted file
 *   describes a screen or a module that is gone.
 * - Each stays under a size: an agent reads the whole file before any code.
 * The vendored skills (.agents/skills/SOURCES.md) are kept as their authors
 * wrote them.
 */

const FRONTEND = resolve(__dirname, "../..")
const REPO = resolve(FRONTEND, "..")

/** Folders with nothing a guide should be checked against. */
const SKIPPED = new Set([
  ".git",
  ".venv",
  "bin",
  "coverage",
  "dist",
  "node_modules",
  "obj",
  "storybook-static",
])

/** Every file of the repo, from its root: "frontend/src/index.css". */
function filesIn(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return SKIPPED.has(entry.name) ? [] : filesIn(path)
    return [relative(REPO, path)]
  })
}
const FILES = filesIn(REPO)

const SKILL = "frontend/.agents/skills/lineage-figma/SKILL.md"

const GUIDES = FILES.filter(
  (file) =>
    file === SKILL ||
    (!file.includes(".agents/skills/") &&
      (/(?:^|\/)(?:AGENTS|CLAUDE)\.md$/.test(file) ||
        /^frontend\/docs\/[^/]+\.md$/.test(file)))
)

const read = (file: string) => readFileSync(join(REPO, file), "utf8")

function shouted(text: string): number[] {
  return text
    .split("\n")
    .flatMap((line, i) =>
      /\b(?:IMPORTANT|MUST|CRITICAL|NEVER|ALWAYS)\b/.test(line) ||
      /double[- ]check/i.test(line)
        ? [i + 1]
        : []
    )
}

it("states rules plainly in every guide of ours", () => {
  const found = GUIDES.flatMap((file) =>
    shouted(read(file)).map((line) => `${file}:${line}`)
  )
  expect(found).toEqual([])
})

it("catches a shouted rule", () => {
  expect(
    shouted("Read it.\nYou MUST read it.\nDouble-check it.\nnever")
  ).toEqual([2, 3])
})

/** Named in a guide and not in this repo, each with why that is right. */
const ELSEWHERE: Readonly<Record<string, string>> = {
  "@ui-sdk/core/web.css": "in the package",
  "controlplane/glossary.md": "in the controlplane repo",
  "evals/baseline.json": "written by --update-baseline; none is committed yet",
  "evals/runs/": "written by an eval run, ignored by git",
  "local/": "public/fixtures/local/, ignored by git",
  "ports.md": "in the controlplane repo",
  "public/fixtures/large/": "written by pnpm fixtures:large, ignored by git",
  "public/fixtures/local/": "a person's own fixtures, ignored by git",
  "public/fixtures/local/network.json": "an example of one",
  "research/agent-scenarios.md": "in the private workspace",
  "storybook-static/": "written by pnpm build-storybook, ignored by git",
}

/**
 * The files and folders a text names in backticks: a name with a known
 * ending, or one ending in "/". Code blocks are left out.
 */
function namedPaths(text: string): string[] {
  const prose = text.replace(/^ *```[\s\S]*?^ *```/gm, "")
  const names = [...prose.matchAll(/`([\w@.][\w@./-]*)`/g)].map((m) => m[1])
  return [...new Set(names)].filter((name) =>
    /(?:\.(?:cjs|css|cs|json|jsonc|md|mjs|py|sh|svg|toml|tsx?|ya?ml)|\/)$/.test(
      name
    )
  )
}

/** A guide writes a path from wherever reads best, so its end has to match. */
function exists(name: string, files: readonly string[]): boolean {
  const end = `/${name.replace(/^(?:\.\.?\/)+/, "")}`
  return files.some((file) =>
    end.endsWith("/") ? `/${file}`.includes(end) : `/${file}`.endsWith(end)
  )
}

it("names only files and folders that exist", () => {
  const gone = GUIDES.flatMap((file) =>
    namedPaths(read(file))
      .filter((name) => !(name in ELSEWHERE) && !exists(name, FILES))
      .map((name) => `${file} names ${name}`)
  )
  expect(gone).toEqual([])
})

it("catches a file that is gone, and not one that is there", () => {
  const text =
    "`panels/gone.tsx`, `gone/`, `map/studio-map.tsx` and `../map/`.\n" +
    "Not a path: `pnpm check`, `src/<name>.tsx`, `scoped`.\n" +
    "```sh\ncat `never-read.ts`\n```"
  const files = ["frontend/src/map/studio-map.tsx"]
  expect(namedPaths(text)).toEqual([
    "panels/gone.tsx",
    "gone/",
    "map/studio-map.tsx",
    "../map/",
  ])
  expect(namedPaths(text).filter((name) => !exists(name, files))).toEqual([
    "panels/gone.tsx",
    "gone/",
  ])
  // The end of a name is not a name: "o-map.tsx" is no file.
  expect(exists("o-map.tsx", files)).toBe(false)
})

it("excuses only names a guide still uses", () => {
  const named = new Set(GUIDES.flatMap((file) => namedPaths(read(file))))
  expect(Object.keys(ELSEWHERE).filter((name) => !named.has(name))).toEqual([])
})

/** The most a guide may hold, in characters, unless SIZES says otherwise. */
const SIZE = 8_000

/*
 * The guides that were longer when this check came (2026-12-27), each at
 * a little over what it held. Out of room: cut something, or link to the code. Lower
 * a number when a guide gets shorter; raise one only for a new subject.
 */
const SIZES: Readonly<Record<string, number>> = {
  [SKILL]: 26_000,
  "agent/AGENTS.md": 45_000,
  "frontend/AGENTS.md": 24_000,
  "frontend/docs/agent-chat.md": 27_000,
  "frontend/docs/design-system.md": 26_000,
  "frontend/docs/fixtures.md": 12_500,
  "frontend/src/data/AGENTS.md": 11_000,
  "frontend/src/screens/studio/AGENTS.md": 16_000,
}

it("keeps every guide short enough to be read whole", () => {
  const over = GUIDES.flatMap((file) => {
    const size = read(file).length
    const most = SIZES[file] ?? SIZE
    return size > most ? [`${file}: ${size} of ${most}`] : []
  })
  expect(over).toEqual([])
})
