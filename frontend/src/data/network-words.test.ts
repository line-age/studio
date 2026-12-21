import { describe, expect, it } from "vitest"

import { NO_CRITERIA, sectionMatches, type ListedSection } from "./derive"
import { sizeRow } from "@/test/size-row"
import { readTyped } from "./edit-rules"
import { ELECTRIC_WORDS, GAS_WORDS, SIZE_FACTS, wordsOf } from "./network-words"
import type { Section } from "./schema"
import { noLine } from "./section-facts"
import { requiredFor } from "./status"
import { toSummary } from "./store/to-network"
import { typedError } from "./store/write-edits"
import { helpSteps, helpWords } from "@/screens/studio/help/steps"
import { storeRows } from "@/test/store-payloads"

describe("the words of a network", () => {
  it("are natural gas's when the network does not say which it is", () => {
    expect(wordsOf({})).toBe(GAS_WORDS)
    expect(wordsOf({ network: "gas" }).Line).toBe("Pipeline")
  })

  it("call electricity's whole a line and its size Voltage, in kV", () => {
    const w = wordsOf({ network: "electric" })
    expect(w.name).toBe("Electricity")
    expect([w.line, w.lines, w.Line, w.Lines]).toEqual([
      "line",
      "lines",
      "Line",
      "Lines",
    ])
    expect(w.size).toMatchObject({ attribute: "Voltage", unit: "kV" })
    expect(noLine(w)).toBe("In no line")
  })

  it("open a network Studio has no words for: its key as its name, lines, no size fact", () => {
    const w = wordsOf({ network: "water" })
    expect(w).toMatchObject({ name: "Water", Line: "Line", size: null })
    expect(requiredFor(w)).toEqual(["Build date"])
    // Help then explains the statuses by the one fact the rule has.
    const meaning = (term: string) =>
      helpWords(w).find((word) => word.term === term)?.meaning
    expect(meaning("Not started")).toBe("Build date is not cited.")
    expect(meaning("Sufficient")).toBe("Build date is cited.")
    expect(meaning("Claim")).toBe(
      "One statement about one attribute of one section, such as its owner."
    )
  })

  it("name every network's size fact once", () => {
    expect(SIZE_FACTS.map((fact) => fact.attribute)).toEqual([
      "Diameter",
      "Voltage",
    ])
  })
})

describe("on electricity", () => {
  it("needs Voltage and Build date cited for sufficient data", () => {
    expect(requiredFor(ELECTRIC_WORDS)).toEqual(["Voltage", "Build date"])
    expect(requiredFor(GAS_WORDS)).toEqual(["Diameter", "Build date"])
  })

  it("takes a voltage typed in kV, and no other unit or none", () => {
    expect(readTyped("voltage", "132 kV")).toEqual({
      ok: true,
      value: { value_num: 132, value_unit: "kV" },
    })
    expect(typedError("Voltage", "132 kV")).toBeUndefined()
    expect(typedError("Voltage", "132")).toMatch(/kV/)
    expect(typedError("Voltage", "132 in")).toMatch(/kV/)
  })

  it("finds a section under its voltage, and never reads a diameter", () => {
    const section = {
      values: [
        { attribute: "Voltage", value: "132 kV", proposals: 0 },
        { attribute: "Diameter", value: "12 in", proposals: 0 },
      ],
    } as unknown as Section
    const keeps = (fact: string, value: string) =>
      sectionMatches(section as ListedSection, {
        ...NO_CRITERIA,
        rows: [{ ...sizeRow(value), fact }],
      })
    expect(keeps(ELECTRIC_WORDS.size!.key, "132 kV")).toBe(true)
    expect(keeps(GAS_WORDS.size!.key, "12 in")).toBe(true)
    expect(keeps(ELECTRIC_WORDS.size!.key, "12 in")).toBe(false)
  })

  it("lists store's rows with Voltage in Diameter's place", () => {
    const rows = storeRows()
    const attributes = (network?: string) =>
      toSummary("A network", rows, { network }).sections[0].values.map(
        (row) => row.attribute
      )
    expect(attributes("electric")).toContain("Voltage")
    expect(attributes("electric")).not.toContain("Diameter")
    expect(attributes("gas")).toContain("Diameter")
    expect(attributes("gas")).not.toContain("Voltage")
    expect(attributes()).toEqual(attributes("gas"))
    expect(toSummary("A network", rows, { network: "electric" }).network).toBe(
      "electric"
    )
  })

  it("says nothing of a pipeline or a diameter in Help", () => {
    const text = [
      ...helpSteps(ELECTRIC_WORDS).flatMap((step) => [step.title, step.body]),
      ...helpWords(ELECTRIC_WORDS).flatMap((word) => [word.term, word.meaning]),
    ].join(" ")
    expect(text).not.toMatch(/pipeline|diameter|\bpipe\b/i)
    expect(text).toContain("Neither Voltage nor Build date is cited.")
    expect(text).toContain("sections in no line")
  })
})
