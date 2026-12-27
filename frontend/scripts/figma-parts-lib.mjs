// The pairing of the app's parts with their Figma parts (figma/parts.json) and
// the last reading of the Figma library (figma/library.json). Shared by
// figma-report.mjs, figma-matched.mjs and src/test/figma-parts.guard.test.ts.
// Nothing here opens Figma.
import { createHash } from "node:crypto"
import { readFileSync, readdirSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const at = (path) => resolve(root, path)
export const PARTS_JSON = at("figma/parts.json")
const LIBRARY_JSON = at("figma/library.json")

/** Class lists several parts wear: a change to one changes each of them. */
const SHARED_STYLES = [
  "components/ui/field-box.ts",
  "components/ui/popup-box.ts",
  "screens/studio/map/map-control.ts",
]

export const readParts = () => JSON.parse(readFileSync(PARTS_JSON, "utf8"))
export const readLibrary = () => JSON.parse(readFileSync(LIBRARY_JSON, "utf8"))
const readSource = (file) => readFileSync(at(`src/${file}`), "utf8")

/** Every file that draws a part of the app, relative to src/. */
export function partFiles() {
  return ["components", "screens"].flatMap((folder) =>
    readdirSync(at(`src/${folder}`), { recursive: true })
      .map((file) => `${folder}/${file.replaceAll("\\", "/")}`)
      .filter((file) => /^(?!.*\.(?:stories|test)\.tsx$).*\.tsx$/.test(file))
  )
}

/** What is wrong with the list itself, one line each. Empty when it is whole. */
export function listProblems(parts, files) {
  const problems = []
  for (const file of files)
    if (!parts[file])
      problems.push(`${file}: no entry in figma/parts.json (lineage-figma)`)
  const holders = new Map()
  for (const [file, entry] of Object.entries(parts)) {
    if (!files.includes(file)) problems.push(`${file}: no such part any more`)
    const says = ["figma", "none", "missing"].filter((key) => entry[key])
    if (says.length !== 1)
      problems.push(`${file}: needs one of figma, none or missing`)
    for (const id of Object.values(entry.figma ?? {})) {
      if (entry.shared) continue
      if (holders.has(id))
        problems.push(`${file}: ${id} is ${holders.get(id)}'s already`)
      holders.set(id, file)
    }
  }
  return problems
}

const digest = (text) =>
  createHash("sha256").update(text).digest("hex").slice(0, 12)

/** The part's code as a hash, with the shared styles it wears; comments left out. */
export function codeHash(file, read = readSource) {
  const own = read(file)
  const worn = SHARED_STYLES.filter((style) => {
    const name = style.split("/").at(-1).replace(".ts", "")
    return new RegExp(`from "[^"]*/${name}"`).test(own)
  })
  const code = [own, ...worn.map((style) => read(style))]
    .join("\n")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "")
    .replace(/\s+/g, " ")
    .trim()
  return digest(code)
}

/** The entry's Figma parts as a hash: their names, kinds and sizes. */
export function figmaHash(entry, library) {
  const ids = Object.values(entry.figma)
  return digest(
    JSON.stringify(library.components.filter(({ id }) => ids.includes(id)))
  )
}

const componentName = (file) =>
  file
    .split("/")
    .at(-1)
    .replace(".tsx", "")
    .split("-")
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join("")

/** The Figma variable a token is read from: by its CSS name, its "from", or its own name. */
function variableOf(token, variables) {
  return (
    variables.find(({ css }) => css === `var(${token.css})`) ??
    variables.find((v) => `${v.collection}/${v.name}` === token.from) ??
    variables.find(
      (v) => v.collection === token.collection && v.name === token.name
    )
  )
}

/** Where Figma and the app differ, in groups of lines. */
export function report({ parts, library, tokens, read = readSource }) {
  const paired = Object.entries(parts).filter(([, entry]) => entry.figma)
  const names = (entry) => Object.keys(entry.figma).join(", ")
  const ids = new Set(library.components.map(({ id }) => id))
  const held = new Set(paired.flatMap(([, e]) => Object.values(e.figma)))

  const changed = paired.flatMap(([file, entry]) => {
    const line = `${file} (${names(entry)})`
    if (!entry.matched) return [`${line}: never matched`]
    const code = entry.matched.code !== codeHash(file, read)
    const figma = entry.matched.figma !== figmaHash(entry, library)
    if (code && figma) return [`${line}: the app and Figma both changed`]
    if (code) return [`${line}: the app changed`]
    return figma ? [`${line}: Figma changed`] : []
  })
  const missing = Object.entries(parts)
    .filter(([, entry]) => entry.missing)
    .map(([file, entry]) => `${file}: ${entry.missing}`)
  const extra = library.components
    .filter(({ id }) => !held.has(id))
    .map(({ name, id, page }) => `${name} (${id}, ${page})`)
  const misnamed = paired
    .filter(([, entry]) => !entry.shared)
    .flatMap(([file, entry]) => {
      const gone = Object.entries(entry.figma)
        .filter(([, id]) => !ids.has(id))
        .map(([name, id]) => `${file}: ${name} (${id}) is not in the library`)
      const name = componentName(file)
      return entry.figma[name]
        ? gone
        : [...gone, `${file}: ${name} in the app, ${names(entry)} in Figma`]
    })
  const values = tokens.variables.flatMap((token) => {
    const variable = variableOf(token, library.variables)
    if (
      !variable ||
      String(variable.value).toLowerCase() === String(token.value).toLowerCase()
    )
      return []
    return [
      `${token.css}: ${token.value} in the app, ${variable.value} in Figma (${variable.collection}/${variable.name})`,
    ]
  })
  return [
    ["Changed since last matched, or never matched", changed],
    ["In the app, not in Figma", missing],
    ["In Figma, not in the app", extra],
    ["Names that differ", misnamed],
    ["Token values that differ", values],
  ]
}
