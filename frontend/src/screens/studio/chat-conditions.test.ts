import { describe, expect, it } from "vitest"

import type { FilterRow } from "@/data/derive"
import { ELECTRIC_WORDS, GAS_WORDS } from "@/data/network-words"

import { conditionsOf, sameRow } from "./chat-conditions"
import { filterState } from "./filters"
import { useStudio } from "./studio-store"
import { filterFacts } from "./table/filter-facts"

/*
 * The chat's filter as its widget reads it: one condition per part still
 * on the screen, each in three parts, and what takes it away.
 */

const words = {
  editionLabel: (id: string) => (id === "ed-1931" ? "1931 edition" : id),
  tracerName: () => "",
  pipelineName: (id: string) => (id === "p-1" ? "North line" : id),
  facts: filterFacts(GAS_WORDS),
}
const off = filterState(useStudio.getInitialState())

const row = (r: Partial<FilterRow>): FilterRow => ({
  fact: "owner",
  comparison: "is",
  values: ["Alder Gas Co."],
  low: null,
  high: null,
  inAnyGroup: false,
  from: "agent",
  ...r,
})

const said = (rows: FilterRow[]) =>
  conditionsOf({ rows }, { ...off, rows }, words).map((c) =>
    [c.fact, c.comparison, c.value].join(" | ")
  )

describe("the chat's filter, condition by condition", () => {
  it("reads each of the Agent's rows as fact, comparison and value", () => {
    expect(
      said([
        row({}),
        row({ fact: "diameter", comparison: "at-least", values: [], low: 16 }),
        row({
          fact: "first_seen",
          comparison: "any-of",
          values: ["ed-1931", "x"],
        }),
        row({ fact: "pipeline", values: ["p-1"] }),
        row({
          fact: "length",
          comparison: "between",
          values: [],
          low: 1,
          high: 9,
        }),
      ])
    ).toEqual([
      "Owner | is | Alder Gas Co.",
      "Diameter | at least | 16 in",
      "First seen | is any of | 1931 edition, x",
      "Pipeline | is | North line",
      "Length | between | 1 km and 9 km",
    ])
  })

  it("names any quantity and its unit from the rules file", () => {
    const electric = { ...words, facts: filterFacts(ELECTRIC_WORDS) }
    const rows = [
      row({ fact: "voltage", comparison: "any-of", values: ["132 kV"] }),
      row({
        fact: "voltage",
        comparison: "at-least",
        values: [],
        low: 66,
      }),
      row({ fact: "lanes", comparison: "at-most", values: [], high: 2 }),
    ]
    expect(
      conditionsOf({ rows }, { ...off, rows }, electric).map((c) =>
        [c.fact, c.comparison, c.value].join(" | ")
      )
    ).toEqual([
      "Voltage | is | 132 kV",
      "Voltage | at least | 66 kV",
      "Lanes | at most | 2",
    ])
  })

  it("says Unknown as the word, and a comparison with no value bare", () => {
    expect(
      said([
        row({ comparison: "unknown", values: [] }),
        row({ comparison: "cited", values: [] }),
        row({ fact: "*", comparison: "proposal-waiting", values: [] }),
        row({ comparison: "is-not" }),
        row({ comparison: "at-most", values: [], fact: "length", high: 5 }),
      ])
    ).toEqual([
      "Owner | is | ",
      "Owner | is | cited",
      "A section | has a claim waiting for review | ",
      "Owner | is not | Alder Gas Co.",
      "Length | at most | 5 km",
    ])
    const [unknown] = conditionsOf(
      { rows: [row({ comparison: "unknown", values: [] })] },
      { ...off, rows: [row({ comparison: "unknown", values: [] })] },
      words
    )
    expect(unknown.value).toBeNull()
  })

  it("reads the panel's filters and the switch, and takes each away alone", () => {
    const set = {
      scope: "unplaced" as const,
      firstSeenEditions: ["ed-1931"],
      needsDecisionOnly: true,
    }
    const conditions = conditionsOf(set, { ...off, ...set }, words)
    expect(conditions.map((c) => [c.fact, c.comparison, c.value])).toEqual([
      ["Left list", "on", "Unplaced"],
      ["A section", "has a claim waiting for review", ""],
      ["First seen", "is", "1931 edition"],
    ])
    expect(conditions.map((c) => c.remove)).toEqual([
      { scope: "all" },
      { needsDecisionOnly: false },
      { firstSeenEditions: [] },
    ])
  })

  it("leaves out what the screen no longer holds as the chat set it", () => {
    const set = { firstSeenEditions: ["ed-1931"], rows: [row({})] }
    expect(
      conditionsOf(set, { ...off, firstSeenEditions: ["ed-1937"] }, words)
    ).toEqual([])
  })

  it("takes away only its own row, and finds it whether it keeps Unknown or not", () => {
    const mine = row({})
    const person = row({ fact: "state", values: ["Ohio"], from: "person" })
    const kept = { ...mine, keepsUnknown: true }
    expect(sameRow(mine, kept)).toBe(true)
    const [condition] = conditionsOf(
      { rows: [mine] },
      { ...off, rows: [person, kept] },
      words
    )
    expect(condition.remove).toEqual({ rows: [person] })
  })
})
