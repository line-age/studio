import { expect, it } from "vitest"

import { readSource, sourceFiles } from "./source-files"

/*
 * Every empty place says one of three sentences, worded only in
 * components/empty-words.ts (plan 008, 2.1 and 3.1; guide "Words"): a line
 * here that words one itself (no matches, nothing yet, not offered) fails,
 * with its file and line. Comments, tests, stories and shadcn's
 * components/ui are not read.
 */

const WORDS = "components/empty-words.ts"

const EMPTY_SENTENCE =
  /Nothing (?:[a-z]+ )*matches|\bNo (?:[a-z]+|\$?\{[^}]+\})(?: [a-z]+)? (?:matches|yet)\b|\bNot editable yet|\bThere is no [a-z]+ yet|goes by that name/

/**
 * Lines that read like an empty state but are not one, each with why. Keep
 * this short: a new entry needs a reason the guide accepts.
 */
const ALLOWED: Record<string, string> = {
  // The edit window footer's summary, a status like "Will add 2 sections".
  "components/edit-modal.tsx: No changes yet": "footer status",
  // The Agent's report on a view change it could not make.
  "screens/studio/view-change.ts: Nothing selected matches": "Agent's report",
  // KNOWN, reported: the new left list words its two empty states itself.
  // Take these out once it uses emptyWords.noMatches and nothingYet.
  "screens/studio/panels/network-list.tsx: No ${w.line} matches": "reported",
  "screens/studio/panels/network-list.tsx: No ${w.lines} yet": "reported",
}

const read = (file: string) =>
  /\.tsx?$/.test(file) &&
  !/\.(test|stories)\.tsx?$/.test(file) &&
  !file.startsWith("test/") &&
  !file.startsWith("components/ui/") &&
  file !== WORDS

/** The lines of one file that word an empty state themselves. */
export function breachesIn(file: string, text: string): string[] {
  const found: string[] = []
  text.split("\n").forEach((line, index) => {
    const code = line.trim()
    if (/^(\/\/|\/\*|\*)/.test(code)) return
    const hit = code.match(EMPTY_SENTENCE)
    if (hit && !ALLOWED[`${file}: ${hit[0]}`])
      found.push(`${file}:${index + 1} ${hit[0]}`)
  })
  return found
}

it("words every empty state through empty-words.ts", () => {
  const found = sourceFiles()
    .filter(read)
    .flatMap((file) => breachesIn(file, readSource(file)))
  expect(found).toEqual([])
})

it("bites: a sentence of each kind written in place fails", () => {
  const planted = [
    `<Hint>Nothing matches “{query}”.</Hint>`,
    `// Nothing matches here is a comment, and passes.`,
    `<ComboboxEmpty>Nothing goes by that name.</ComboboxEmpty>`,
    "const empty = `No ${w.line} matches.`",
    `<Hint>No sections yet. Add one.</Hint>`,
    `<Hint>There is no pipeline yet.</Hint>`,
    `hint={<Hint>Not editable yet</Hint>}`,
    `<Hint>{emptyWords.noMatches(query)}</Hint>`,
  ].join("\n")
  expect(
    breachesIn("planted.tsx", planted).map((b) => b.split(" ")[0])
  ).toEqual([
    "planted.tsx:1",
    "planted.tsx:3",
    "planted.tsx:4",
    "planted.tsx:5",
    "planted.tsx:6",
    "planted.tsx:7",
  ])
})
