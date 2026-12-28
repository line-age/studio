import { expect, it } from "vitest"

import { readSource, sourceFiles } from "./source-files"

/*
 * Storybook stays in order (docs/design-system.md, "In code"): every entry is
 * in one of the sidebar's groups, under its component's own name, and no
 * shared part is kept only for its stories. knip cannot see the last one: a
 * story counts as a use there.
 */

const GROUPS =
  /^(?:Foundations|Buttons|Forms|Menus and pop-ups|Labels|Feedback|Layout|Sign in|Studio\/(?:Screen|Top bar|List|Map|Table|Details|Agent\/(?:Chat|Cards|Citation|Widgets)|Help))\/[^/]+(?:\/[^/]+)?$/

/** Kept with only their stories: waiting for the screen that uses them. */
const WAITING: Record<string, string> = {
  "components/date-field.tsx":
    "A date typed or picked, for the first date a person sets",
  "components/legend.tsx":
    "What the map's colours mean, under a line of the chat",
  "components/ui/kbd.tsx": "A key to press, for the first shortcut shown",
  "components/ui/radio-group.tsx": "One of a few, for the first form that asks",
}

const files = sourceFiles()
const stories = files.filter((file) => file.endsWith(".stories.tsx"))

it("puts every story in one of the sidebar's groups", () => {
  const titles = stories.map((file) => ({
    file,
    title:
      /const meta = \{\s*title: "([^"]+)"/.exec(readSource(file))?.[1] ?? "",
  }))
  expect(titles.filter(({ title }) => !GROUPS.test(title))).toEqual([])
  expect(new Set(titles.map(({ title }) => title)).size).toBe(titles.length)
})

it("keeps no shared part that only its stories use", () => {
  const app = files
    .filter((file) => /\.tsx?$/.test(file))
    .filter((file) => !/\.(?:stories|test)\.tsx?$|^test\//.test(file))
  const text = new Map(app.map((file) => [file, readSource(file)]))
  const parts = app.filter((file) => /^components\/.*\.tsx$/.test(file))
  const unused = parts.filter((part) => {
    const name = part.replace(/^components\//, "").replace(/\.tsx$/, "")
    const path = new RegExp(`from "(?:@/components|\\.{1,2})/${name}"`)
    const beside = new RegExp(`from "\\./${name.split("/").at(-1) ?? name}"`)
    const folder = part.slice(0, part.lastIndexOf("/") + 1)
    return !app.some(
      (file) =>
        file !== part &&
        (path.test(text.get(file) ?? "") ||
          (file.startsWith(folder) && beside.test(text.get(file) ?? "")))
    )
  })
  expect(unused.sort()).toEqual(Object.keys(WAITING).sort())
})

it("never points from the code to a design file: Storybook is the reference", () => {
  const pointing = files.filter(
    (file) =>
      /\.(?:tsx?|css|md)$/.test(file) &&
      file !== "test/story-groups.guard.test.ts" &&
      /figma/i.test(readSource(file))
  )
  expect(pointing).toEqual([])
})
