import { expect, it } from "vitest"

interface Hit {
  path: string
  line: number
  text: string
}

it("words a line and its size fact in network-words.ts only", async () => {
  // The scanner is a script, so it can be run by hand too.
  const scanner = (await import(
    /* @vite-ignore */ "../../scripts/network-words-scan.mjs" as string
  )) as { scanAll: () => Hit[] }
  const written = scanner
    .scanAll()
    .map((hit) => `${hit.path}:${hit.line}: ${hit.text}`)
  // A text that names a pipeline or a diameter takes the word from the
  // network's words (useWords, or an argument), so another network reads
  // right. A name in code that only looks like one says so on its line:
  // `// words: why`.
  expect(written).toEqual([])
})
