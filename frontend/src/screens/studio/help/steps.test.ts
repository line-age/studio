import { describe, expect, it } from "vitest"

import frontendCopy from "@/data/help-words.json"

import { HELP_STEPS, HELP_WORDS } from "./steps"

const AGENT_COPY = import.meta.glob(
  "../../../../../agent/contract/help-words.json",
  { eager: true, import: "default" }
)

const texts = [
  ...HELP_STEPS.flatMap((step) => [step.title, step.body]),
  ...HELP_WORDS.flatMap((word) => [word.term, word.meaning]),
]

describe("the words of Help", () => {
  it("says claim, never fact", () => {
    for (const text of texts) expect(text).not.toMatch(/\bfacts?\b/i)
  })

  it("names nothing the redesigned screen no longer has", () => {
    for (const text of texts)
      expect(text).not.toMatch(/switch|pop-?up|window|right.click/i)
  })

  it("uses no dash as a separator", () => {
    for (const text of texts) expect(text).not.toMatch(/[–—]| - /)
  })

  it("says plainly where the Agent answers and where it cannot yet", () => {
    const agent = HELP_STEPS.find((step) => step.id === "agent")
    expect(agent?.body).toMatch(/The Agent answers on saved data/)
    expect(agent?.body).toMatch(/on this sample it cannot yet/)
  })

  it("has one id per step", () => {
    const ids = HELP_STEPS.map((step) => step.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it("means what the Agent says a word means: one file, two copies", () => {
    const agentCopy = Object.values(AGENT_COPY)[0]
    expect(agentCopy).toBeDefined()
    expect(frontendCopy).toEqual(agentCopy)
  })

  it("fills a word's slots with the network's words", () => {
    const meaning = (term: string) =>
      HELP_WORDS.find((word) => word.term === term)?.meaning
    expect(meaning("Pipeline")).toMatch(
      /^One named system of pipe as a whole, made/
    )
    expect(meaning("Claim")).toMatch(/such as its owner or its diameter\.$/)
    expect(texts.join(" ")).not.toMatch(/[{}]/)
  })
})
