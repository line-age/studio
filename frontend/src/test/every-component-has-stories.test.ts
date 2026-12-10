import { expect, it } from "vitest"

import { sourceFiles } from "./source-files"

/*
 * Every part in src/components/ (ours, shadcn's and the icons) has stories
 * beside it: the page a person looks at beside Figma's library, with its
 * axe check and approved screenshot (frontend AGENTS.md, "A new component
 * comes with its tests"). A part added without them fails here.
 */

const files = sourceFiles("components").map((file) =>
  file.replace("components/", "")
)

const parts = files.filter(
  (file) =>
    file.endsWith(".tsx") &&
    !file.endsWith(".stories.tsx") &&
    !file.endsWith(".test.tsx")
)

const storied = new Set(
  files
    .filter((file) => file.endsWith(".stories.tsx"))
    .map((file) => file.replace(".stories.tsx", ".tsx"))
)

it("gives every part in src/components stories", () => {
  expect(parts.filter((part) => !storied.has(part))).toEqual([])
})
