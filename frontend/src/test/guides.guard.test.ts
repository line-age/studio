import { readdirSync, readFileSync } from "node:fs"
import { join, relative, resolve } from "node:path"
import { expect, it } from "vitest"

/*
 * The frontend's guides state rules plainly (the checks plan, R10): a rule
 * says when it applies and why. Capitals that shout (IMPORTANT, MUST,
 * NEVER...) and "double-check your work" stand in for that and are left out.
 * Our guides: AGENTS.md, CLAUDE.md, docs/ and the one skill written here
 * (lineage-figma); the vendored skills (.agents/skills/SOURCES.md) are kept
 * as their authors wrote them.
 */

const FRONTEND = resolve(__dirname, "../..")
const GUIDES = [
  "AGENTS.md",
  "CLAUDE.md",
  "src/data/AGENTS.md",
  "src/screens/sign-in/AGENTS.md",
  "src/screens/studio/AGENTS.md",
  "src/screens/studio/map/AGENTS.md",
  "src/screens/studio/help/AGENTS.md",
  ".agents/skills/lineage-figma/SKILL.md",
  ...readdirSync(join(FRONTEND, "docs"))
    .filter((f) => f.endsWith(".md"))
    .map((f) => `docs/${f}`),
]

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
    shouted(readFileSync(join(FRONTEND, file), "utf8")).map(
      (line) => `${relative(FRONTEND, join(FRONTEND, file))}:${line}`
    )
  )
  expect(found).toEqual([])
})

it("catches a shouted rule", () => {
  expect(
    shouted("Read it.\nYou MUST read it.\nDouble-check it.\nnever")
  ).toEqual([2, 3])
})
