import { describe, expect, it } from "vitest"

import {
  allowsSeveral,
  buildDateOf,
  buildSpanOf,
  contradicting,
  contradiction,
  entriesOf,
  factRow,
  FROM_PIPELINE_KEYS,
  latest,
  periodOf,
} from "./facts"
import type { Claim } from "./schema"

/*
 * The rules of facts.ts at their edges: what each one returns exactly, where
 * facts.test.ts shows the common case. Written from the mutants Stryker made
 * that no test told apart (the checks plan, R13).
 */

const c = (value: string, valid?: string) => ({ value, valid })
const status = (value: string, valid: string, mapOnly = false) => ({
  value,
  valid,
  mapOnly,
})

describe("entriesOf", () => {
  const citation = (inheritedFrom?: string) => ({
    source: "Example Journal",
    ...(inheritedFrom ? { inheritedFrom } : {}),
  })
  const claim = (fields: Partial<Claim>): Claim => ({
    attribute: "Diameter",
    value: "12 in",
    citations: [],
    proposals: [],
    ...fields,
  })

  it("gives the accepted claim every field it has, then each proposal", () => {
    const entries = entriesOf(
      claim({
        id: "c-1",
        valid: "1931",
        madeAt: "2026-11-02",
        replaced: [{ value: "10 in" }] as unknown as Claim["replaced"],
        citations: [citation("s-9"), citation("s-9")],
        proposals: [
          { id: "p-1", value: "16 in", citation: citation() },
        ] as Claim["proposals"],
      })
    )
    expect(entries).toEqual([
      {
        id: "c-1",
        value: "12 in",
        state: "accepted",
        valid: "1931",
        madeAt: "2026-11-02",
        inheritedFrom: "s-9",
        replaced: [{ value: "10 in" }],
        citations: [citation("s-9"), citation("s-9")],
      },
      {
        id: "p-1",
        value: "16 in",
        state: "proposed",
        replaced: [],
        citations: [citation()],
      },
    ])
  })

  it("leaves out what a claim does not have, and names no history it mixes", () => {
    const [entry] = entriesOf(
      claim({ citations: [citation("s-1"), citation("s-2")] })
    )
    expect(entry).toEqual({
      value: "12 in",
      state: "accepted",
      replaced: [],
      citations: [citation("s-1"), citation("s-2")],
    })
  })

  it("is only the proposals for an Unknown value, and is store's own entries when it has them", () => {
    const proposal = { value: "16 in", citation: citation() }
    expect(
      entriesOf(
        claim({ value: null, proposals: [proposal] as Claim["proposals"] })
      )
    ).toEqual([
      {
        value: "16 in",
        state: "proposed",
        replaced: [],
        citations: [citation()],
      },
    ])
    const stored = [
      { value: "8 in", state: "accepted", replaced: [], citations: [] },
    ] as Claim["entries"]
    expect(entriesOf(claim({ entries: stored }))).toBe(stored)
  })
})

describe("periodOf, at its edges", () => {
  it("reads a year with spaces around it, and a range written with spaces", () => {
    expect(periodOf(" 1931")).toEqual({ start: 1931, end: 1931 })
    expect(periodOf("1929 / 1935")).toEqual({ start: 1929, end: 1935 })
  })

  it("refuses a range with an end it cannot read", () => {
    expect(periodOf("abc/1935")).toBeNull()
    expect(periodOf("1931/abc")).toBeNull()
  })

  it("reads a range of one year, and refuses one that runs backwards", () => {
    expect(periodOf("1931/1931")).toEqual({ start: 1931, end: 1931 })
    expect(periodOf("1940/1930")).toBeNull()
  })
})

describe("latest, at its edges", () => {
  it("puts the later start first when two end in the same year", () => {
    expect(latest([c("A", "1920/1940"), c("B", "1935/1940")])).toEqual([
      c("B", "1935/1940"),
      c("A", "1920/1940"),
    ])
  })

  it("keeps every tie in the order given", () => {
    const tied = [c("A"), c("B"), c("C"), c("D")]
    expect(latest(tied)).toEqual(tied)
    const dated = [c("A", "1931"), c("B", "1931"), c("C", "1931")]
    expect(latest(dated)).toEqual(dated)
  })
})

describe("allowsSeveral", () => {
  it("is false for an attribute store does not know", () => {
    expect(allowsSeveral("no_such_attribute")).toBe(false)
    expect(allowsSeveral("owner")).toBe(true)
  })
})

describe("contradicting, at its edges", () => {
  it("marks within one attribute only, and never an Unknown value", () => {
    const claims = [
      { attribute: "Owner", value: "Alder Gas Co." },
      { attribute: "Diameter", value: "12 in", valid: "1931" },
      { attribute: "Diameter", value: null, valid: "1931" },
      { attribute: "Status", value: "operational", valid: "1931" },
    ]
    const keyOf = (a: string) => a.toLowerCase()
    expect(contradicting(claims, keyOf).size).toBe(0)
  })

  it("compares only the attribute's own claims, not another attribute's", () => {
    const owner = { attribute: "Operator", value: "Alder", valid: "1931" }
    const diameter = { attribute: "Diameter", value: "12 in", valid: "1931" }
    const marked = contradicting([owner, diameter], (a) => a.toLowerCase())
    expect([...marked.keys()]).toEqual([])
  })
})

describe("FROM_PIPELINE_KEYS", () => {
  it("names store's key for each fact a section takes from its pipeline", () => {
    expect(FROM_PIPELINE_KEYS).toEqual({
      Name: "name",
      Owner: "owner",
      Operator: "operator",
    })
  })
})

describe("factRow against the pipeline, at its edges", () => {
  it("counts a value the same whatever its case and spaces", () => {
    expect(
      factRow("operator", [c("Alder Gas Co.")], [c(" alder gas co. ")])
    ).toEqual({ value: "Alder Gas Co." })
    expect(factRow("owner", [c("ALDER")], [c("alder"), c("Birch")])).toEqual({
      value: "ALDER",
    })
  })

  it("marks an owner when any one of the section's is not among the pipeline's", () => {
    const row = factRow("owner", [c("Alder"), c("Cedar")], [c("Alder")])
    expect(row.notice).toBe(
      "Differs from the pipeline, which has Alder. One of the two may be wrong."
    )
  })

  it("compares a one-at-a-time fact with what the pipeline has now, not before", () => {
    const row = factRow(
      "operator",
      [c("Alder")],
      [c("Alder", "1930"), c("Birch", "1940")]
    )
    expect(row.notice).toBe(
      "Differs from the pipeline, which has Birch. One of the two may be wrong."
    )
  })

  it("does not mark a pipeline's own value shown on a section with none", () => {
    expect(factRow("operator", [], [c("Alder")])).toEqual({
      value: "Alder",
      fromPipeline: true,
    })
  })

  it("ends the pipeline's value with one full stop", () => {
    expect(factRow("operator", [c("Alder")], [c("Birch Co.")]).notice).toBe(
      "Differs from the pipeline, which has Birch Co. One of the two may be wrong."
    )
  })
})

describe("contradiction", () => {
  it("looks at every pair, the last two included", () => {
    expect(
      contradiction("diameter", [
        c("8 in", "1920"),
        c("8 in", "1925"),
        c("10 in", "1925"),
      ])
    ).toEqual([c("8 in", "1925"), c("10 in", "1925")])
  })
})

describe("buildDateOf, at its edges", () => {
  it("reads the earliest operation, dated ones before undated", () => {
    expect(
      buildDateOf([
        status("operational", "1950"),
        status("operational", "unclear"),
        status("operational", "1941"),
        status("operational", "1945"),
      ])?.value
    ).toBe("In service by 1941")
    expect(
      buildDateOf([
        status("operational", "unclear"),
        status("operational", "1941"),
      ])?.value
    ).toBe("In service by 1941")
  })

  it("is no range when building and operation are the same year", () => {
    const both = [
      status("under_construction", "1940"),
      status("operational", "1940"),
    ]
    expect(buildDateOf(both)).toEqual({
      value: "In service by 1940",
      from: [both[1]],
    })
  })

  it("is no range when the construction year cannot be read", () => {
    const both = [
      status("under_construction", "early thirties"),
      status("operational", "1940"),
    ]
    expect(buildDateOf(both)?.value).toBe("In service by 1940")
  })

  it("gives a construction period it cannot read as written, and what it read", () => {
    const building = status("under_construction", "early thirties")
    expect(buildDateOf([building])).toEqual({
      value: "Under construction, early thirties",
      from: [building],
    })
    const dated = status("under_construction", "1939")
    expect(buildDateOf([dated])).toEqual({
      value: "Under construction in 1939",
      from: [dated],
    })
  })
})

describe("buildSpanOf, at its edges", () => {
  it("is null for no words", () => {
    expect(buildSpanOf(null)).toBeNull()
  })

  it("reads a range only when the words are the range alone", () => {
    expect(buildSpanOf("about 1939 to 1940")).toEqual({ from: 1939, to: 1939 })
    expect(buildSpanOf("1939 to 1940, roughly")).toEqual({
      from: 1939,
      to: 1939,
    })
  })

  it("reads 'by' only at the start", () => {
    expect(buildSpanOf("Not In service by 1940")).toEqual({
      from: 1940,
      to: 1940,
    })
  })
})
