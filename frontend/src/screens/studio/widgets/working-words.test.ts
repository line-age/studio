import { describe, expect, it } from "vitest"

import {
  planningWords,
  readingWords,
  shownYet,
  thinkingWords,
} from "./working-words"

describe("the working line's words", () => {
  it("says Still thinking from eight seconds", () => {
    expect(thinkingWords(7999)).toBe("Thinking")
    expect(thinkingWords(8000)).toBe("Still thinking")
  })

  it("plans only when more than one tool is needed", () => {
    expect(planningWords(1)).toBeNull()
    expect(planningWords(3)).toBe("Planning 3 steps")
  })

  it("counts what it reads when it knows how many", () => {
    expect(readingWords(81, "passages")).toBe("Reading 81 passages")
    expect(readingWords()).toBe("Reading the result")
  })

  it("draws no step shorter than 400 ms", () => {
    expect(shownYet(399)).toBe(false)
    expect(shownYet(400)).toBe(true)
  })
})
