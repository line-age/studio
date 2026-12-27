import { expect, it } from "vitest"

import { readSource, sourceFiles } from "./source-files"

/*
 * Every part of the app is paired with its Figma part, or says why it has
 * none (figma/parts.json; the lineage-figma skill says how). The list is held
 * here; where the two differ is a report (pnpm figma:report), never a failure.
 */

interface Entry {
  figma?: Record<string, string>
  shared?: boolean
  none?: string
  missing?: string
  matched?: { code: string; figma: string } | null
}
type Parts = Record<string, Entry>
interface Library {
  components: { name: string; id: string; page: string }[]
  variables: {
    collection: string
    name: string
    css: string | null
    value: string | number
  }[]
}
interface Tokens {
  variables: {
    collection: string
    name: string
    css: string
    value: string | number
    from?: string
  }[]
}
interface Lib {
  readParts: () => { parts: Parts }
  partFiles: () => string[]
  listProblems: (parts: Parts, files: string[]) => string[]
  codeHash: (file: string, read: (file: string) => string) => string
  figmaHash: (entry: Entry, library: Library) => string
  report: (input: {
    parts: Parts
    library: Library
    tokens: Tokens
    read: (file: string) => string
  }) => [string, string[]][]
}

const lib = (await import(
  /* @vite-ignore */ "../../scripts/figma-parts-lib.mjs" as string
)) as Lib

const CHIP = "components/chip.tsx"
const LIBRARY: Library = {
  components: [{ name: "Chip", id: "1:10", page: "Components" }],
  variables: [],
}
const code: Record<string, string> = {
  [CHIP]: 'import { fieldBox } from "@/components/ui/field-box"',
  "components/ui/field-box.ts": 'export const fieldBox = "rounded-md"',
}
const read = (file: string) => code[file] ?? ""

/** The report's five groups, for a small list. */
function groups(
  parts: Parts,
  more: { library?: Library; tokens?: Tokens; read?: typeof read } = {}
) {
  const [changed, missing, extra, misnamed, values] = lib
    .report({
      parts,
      library: LIBRARY,
      tokens: { variables: [] },
      read,
      ...more,
    })
    .map(([, lines]) => lines)
  return { changed, missing, extra, misnamed, values }
}

const level = (): Entry => {
  const entry: Entry = { figma: { Chip: "1:10" } }
  entry.matched = {
    code: lib.codeHash(CHIP, read),
    figma: lib.figmaHash(entry, LIBRARY),
  }
  return entry
}

it("pairs every part of the app with its Figma part, or says why not", () => {
  expect(lib.listProblems(lib.readParts().parts, lib.partFiles())).toEqual([])
})

it("keeps Figma node ids out of the code: the list is their one home", () => {
  const id = /`\d{1,4}:\d{1,6}`|Figma[^"\n]{0,60}\b\d{1,4}:\d{2,6}\b/
  const self = "test/figma-parts.guard.test.ts"
  const holding = sourceFiles().filter(
    (file) =>
      /\.(?:tsx?|css|md)$/.test(file) &&
      file !== self &&
      id.test(readSource(file))
  )
  expect(holding).toEqual([])
})

it("names a part that has no entry, and an entry that has no part", () => {
  expect(lib.listProblems({}, [CHIP])).toEqual([
    expect.stringContaining(CHIP) as string,
  ])
  expect(lib.listProblems({ [CHIP]: { none: "why" } }, [])).toEqual([
    `${CHIP}: no such part any more`,
  ])
})

it("takes a reason in place of a Figma part, but not an empty entry", () => {
  expect(lib.listProblems({ [CHIP]: { none: "why" } }, [CHIP])).toEqual([])
  expect(lib.listProblems({ [CHIP]: {} }, [CHIP])).toHaveLength(1)
})

it("lets two parts hold one Figma part only when one says it shares it", () => {
  const files = [CHIP, "components/pin.tsx"]
  const figma = { Chip: "1:10" }
  const pair = (shared: boolean) =>
    lib.listProblems(
      { [CHIP]: { figma }, "components/pin.tsx": { figma, shared } },
      files
    )
  expect(pair(false)).toEqual([
    "components/pin.tsx: 1:10 is " + CHIP + "'s already",
  ])
  expect(pair(true)).toEqual([])
})

it("reports a part never matched, and nothing for one that is level", () => {
  expect(groups({ [CHIP]: { figma: { Chip: "1:10" } } }).changed).toEqual([
    `${CHIP} (Chip): never matched`,
  ])
  expect(groups({ [CHIP]: level() }).changed).toEqual([])
})

it("reports a part whose code, shared style or Figma part changed", () => {
  const parts = { [CHIP]: level() }
  const edited = (file: string) => (asked: string) =>
    asked === file ? `${read(asked)} // more\nconst more = 1` : read(asked)
  const said = [`${CHIP} (Chip): the app changed`]
  expect(groups(parts, { read: edited(CHIP) }).changed).toEqual(said)
  expect(
    groups(parts, { read: edited("components/ui/field-box.ts") }).changed
  ).toEqual(said)
  const library = {
    ...LIBRARY,
    components: [{ name: "Chip", id: "1:10", page: "Forms" }],
  }
  expect(groups(parts, { library }).changed).toEqual([
    `${CHIP} (Chip): Figma changed`,
  ])
})

it("does not report a part whose comments alone changed", () => {
  const commented = (file: string) => `/* A chip. */\n// Small.\n${read(file)}`
  expect(groups({ [CHIP]: level() }, { read: commented }).changed).toEqual([])
})

it("reports parts on one side only, and names that differ", () => {
  expect(groups({ [CHIP]: { missing: "Not drawn" } })).toMatchObject({
    missing: [`${CHIP}: Not drawn`],
    extra: ["Chip (1:10, Components)"],
  })
  expect(groups({ [CHIP]: { figma: { Tag: "1:11" } } }).misnamed).toEqual([
    `${CHIP}: Tag (1:11) is not in the library`,
    `${CHIP}: Chip in the app, Tag in Figma`,
  ])
})

it("reports a token whose value in Figma is another", () => {
  const variable = { collection: "Scale", name: "radius/sm", value: 6 }
  const token = { ...variable, css: "--radius-sm", value: 4 }
  const values = (value: number) =>
    groups(
      {},
      {
        library: { ...LIBRARY, variables: [{ ...variable, css: null, value }] },
        tokens: { variables: [token] },
      }
    ).values
  expect(values(6)).toEqual([
    "--radius-sm: 4 in the app, 6 in Figma (Scale/radius/sm)",
  ])
  expect(values(4)).toEqual([])
})
