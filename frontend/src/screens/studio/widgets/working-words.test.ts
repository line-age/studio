import { describe, expect, it } from "vitest"

import {
  planningWords,
  readingWords,
  shownYet,
  thinkingWords,
  workingLine,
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

describe("the working line for the Agent's steps", () => {
  const thinking = {
    text: "Reading the data",
    done: false,
    phase: "thinking" as const,
  }

  it("thinks, then says Still thinking from eight seconds", () => {
    expect(workingLine([thinking], 0).words).toBe("Thinking")
    expect(workingLine([thinking], 8000).words).toBe("Still thinking")
    expect(workingLine([], 0).words).toBe("Thinking")
  })

  it("keeps one key while it thinks, so the clock runs on across its steps", () => {
    const writing = {
      text: "Writing the answer",
      done: false,
      phase: "thinking" as const,
    }
    expect(workingLine([thinking]).key).toBe(workingLine([writing]).key)
  })

  it("is quick while reading the result is under 400 ms", () => {
    const reading = {
      text: "Reading the result",
      done: false,
      phase: "reading" as const,
    }
    expect(workingLine([reading], 399)).toMatchObject({ quick: true })
    expect(workingLine([reading], 400)).toMatchObject({
      quick: false,
      words: "Reading the result",
    })
  })

  it("says any other step in its own words", () => {
    expect(
      workingLine([{ text: "Checking the answer", done: false }]).words
    ).toBe("Checking the answer")
  })
})
