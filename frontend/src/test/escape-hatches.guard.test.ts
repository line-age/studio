import { describe, expect, it } from "vitest"

import { readSource, sourceFiles } from "./source-files"

/*
 * Every place a check is switched off says why (the checks plan, R7). ESLint
 * already reports a disable that silences nothing, and ban-ts-comment wants a
 * description on @ts-expect-error. This adds the reason to every
 * eslint-disable: after its rules (`-- why`), or as a comment on the line
 * above. components/ui is shadcn's code, kept as shadcn writes it.
 */

const DISABLE = /(?:\/\/|\/\*)\s*eslint-disable(?:-next-line|-line)?\b(.*)$/

function disablesWithoutReason(files: Record<string, string>): string[] {
  const missing: string[] = []
  for (const [path, text] of Object.entries(files)) {
    const lines = text.split("\n")
    lines.forEach((line, n) => {
      const found = DISABLE.exec(line)
      if (!found) return
      const above = (lines[n - 1] ?? "").trim()
      const saysWhy = /--\s*\S/.test(found[1] ?? "") || above.startsWith("//")
      if (!saysWhy) missing.push(`${path}:${n + 1}`)
    })
  }
  return missing
}

const checked = sourceFiles().filter(
  (file) =>
    /\.(ts|tsx)$/.test(file) &&
    !file.startsWith("components/ui/") &&
    file !== "test/escape-hatches.guard.test.ts"
)

describe("escape hatches", () => {
  it("every eslint-disable says why", () => {
    const files = Object.fromEntries(checked.map((f) => [f, readSource(f)]))
    expect(disablesWithoutReason(files)).toEqual([])
  })

  it("a disable with no reason is caught", () => {
    const planted = [
      "useEffect(() => {}, [])",
      "// eslint-disable-next-line react-hooks/exhaustive-deps",
      "const a = 1 // eslint-disable-line no-console -- logged on purpose",
      "// Once, when it opens.",
      "// eslint-disable-next-line react-hooks/exhaustive-deps",
    ].join("\n")
    expect(disablesWithoutReason({ "planted.ts": planted })).toEqual([
      "planted.ts:2",
    ])
  })
})
