import { describe, expect, it } from "vitest"

import { acceptWords, confidenceWords, type SourceRow } from "./accept-words"

const row = (over: Partial<SourceRow>): SourceRow => ({
  attribute: "Owner",
  value: "Harlow Gas Company",
  inStore: null,
  confidence: 0.85,
  ticked: true,
  ...over,
})

describe("what Accept will do", () => {
  it("saves values store lacks, each cited to this page", () => {
    const words = acceptWords([
      row({}),
      row({ attribute: "Built", value: "1949" }),
    ])
    expect(words).toEqual({
      line: "Saves 2, cited to this page",
      button: "Accept 2",
      count: 2,
    })
  })

  it("adds a source where store already holds the value", () => {
    const words = acceptWords([row({ value: "16 in", inStore: "16 in" })])
    expect(words).toEqual({ line: "Adds 1 source", button: "Accept", count: 1 })
  })

  it("says both when the ticked rows do both, and leaves unticked rows out", () => {
    const words = acceptWords([
      row({}),
      row({ attribute: "Diameter", value: "16 in", inStore: "16 in" }),
      row({ attribute: "Built", value: "1949", ticked: false }),
    ])
    expect(words.line).toBe("Saves 1, cited to this page; Adds 1 source")
    expect(words.button).toBe("Accept 2")
  })

  it("offers nothing when nothing is ticked", () => {
    expect(acceptWords([row({ ticked: false })]).count).toBe(0)
  })

  it("reads confidence as a decimal", () => {
    expect(confidenceWords(0.8)).toBe("0.80")
  })
})
