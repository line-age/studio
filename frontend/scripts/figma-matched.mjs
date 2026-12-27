// Marks parts as level with Figma, once an agent has compared the story with
// the Figma part: pnpm figma:matched components/chip.tsx [more files]
import { writeFileSync } from "node:fs"
import {
  PARTS_JSON,
  codeHash,
  figmaHash,
  readLibrary,
  readParts,
} from "./figma-parts-lib.mjs"

const list = readParts()
const library = readLibrary()
const files = process.argv.slice(2).map((file) => file.replace(/^src\//, ""))
const unknown = files.filter((file) => !list.parts[file]?.figma)
if (!files.length || unknown.length) {
  console.error(
    files.length
      ? `Not paired in figma/parts.json: ${unknown.join(", ")}`
      : "Name the part files that are level, relative to src/."
  )
  process.exit(1)
}
for (const file of files) {
  const entry = list.parts[file]
  entry.matched = { code: codeHash(file), figma: figmaHash(entry, library) }
}
writeFileSync(PARTS_JSON, `${JSON.stringify(list, null, 2)}\n`)
console.log(`Marked level: ${files.join(", ")}`)
