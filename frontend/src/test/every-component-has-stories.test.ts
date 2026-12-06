import { expect, it } from "vitest"

/*
 * Every part in src/components/ (ours, shadcn's and the icons) has stories
 * beside it: the page a person looks at beside Figma's library, with its
 * axe check and approved screenshot (frontend AGENTS.md, "A new component
 * comes with its tests"). A part added without them fails here.
 */

const parts = Object.keys(
  import.meta.glob([
    "../components/**/*.tsx",
    "!**/*.stories.tsx",
    "!**/*.test.tsx",
  ])
).map((path) => path.replace("../components/", ""))

const storied = new Set(
  Object.keys(import.meta.glob("../components/**/*.stories.tsx")).map((path) =>
    path.replace("../components/", "").replace(".stories.tsx", ".tsx")
  )
)

it("gives every part in src/components stories", () => {
  expect(parts.filter((part) => !storied.has(part))).toEqual([])
})
