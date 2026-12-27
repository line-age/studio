// Lists where the app and the Figma library differ, by part: the work list for
// bringing Figma level after a merge. Reads files only (no Figma, no network)
// and never fails: a difference is work, not an error.
import { readLibrary, readParts, report } from "./figma-parts-lib.mjs"
import { readTokens } from "./tokens-lib.mjs"

const library = readLibrary()
const groups = report({
  parts: readParts().parts,
  library,
  tokens: readTokens(),
})
console.log(`Figma library as read on ${library.source.readAt}`)
for (const [title, lines] of groups) {
  console.log(`\n${title}: ${lines.length}`)
  for (const line of lines) console.log(`  ${line}`)
}
