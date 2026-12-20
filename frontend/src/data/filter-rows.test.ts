import { describe, expect, it } from "vitest"

import electric from "../../public/fixtures/sample-electric.json"
import sample from "../../public/fixtures/sample.json"
import {
  firstSeenEditionId,
  hasCriteria,
  NO_CRITERIA,
  ownersBySection,
  rowState,
  sectionMatches,
  type FilterRow,
} from "./derive"
import { parseNetwork, type Section } from "./schema"

/*
 * How a filter row judges a section, on the invented sample: each
 * comparison, the "any of these" group, and the rows that cannot apply yet.
 */

const network = parseNetwork(sample)
const editionYears = new Map(network.editions.map((e) => [e.id, e.year]))

const row = (r: Partial<FilterRow>): FilterRow => ({
  fact: "diameter",
  comparison: "is",
  values: [],
  low: null,
  high: null,
  inAnyGroup: false,
  from: "person",
  ...r,
})

/** The ids of the sample's sections these rows keep. */
const kept = (
  rows: FilterRow[],
  sections: readonly Section[] = network.sections
) =>
  sections
    .filter((s) =>
      sectionMatches(s, {
        ...NO_CRITERIA,
        rows,
        owners: ownersBySection(network),
        editionYears,
      })
    )
    .map((s) => s.id)

describe("a row's comparison", () => {
  it("is: the value as the row shows it", () => {
    expect(kept([row({ values: ["10 in"] })])).toEqual([
      "s-0146",
      "s-0147",
      "s-0149",
    ])
  })

  it("is not: every section that does not hold it, Unknown too", () => {
    expect(
      kept([row({ comparison: "is-not", values: ["16 in"] })])
    ).toHaveLength(30)
  })

  it("contains: part of a word, in any case", () => {
    const ids = kept([
      row({ fact: "owner", comparison: "contains", values: ["harlow"] }),
    ])
    expect(ids).toHaveLength(12)
    expect(ids).toContain("s-0410")
  })

  it("at most, between: a size by its number", () => {
    expect(kept([row({ comparison: "at-most", high: 8 })])).toHaveLength(12)
    expect(
      kept([row({ comparison: "between", low: 10, high: 12 })])
    ).toHaveLength(7)
  })

  it("compares a size whose sources disagree by the one its row shows", () => {
    const lines = parseNetwork(electric)
    const tarrow = lines.sections.find((s) => s.id === "e-0022")!
    const keeps = (r: Partial<FilterRow>) =>
      sectionMatches(tarrow, {
        ...NO_CRITERIA,
        rows: [row({ fact: "voltage", ...r })],
        owners: ownersBySection(lines),
      })
    expect(tarrow.values.find((v) => v.attribute === "Voltage")).toMatchObject({
      value: "132 kV",
      conflict: true,
    })
    expect(keeps({ comparison: "at-least", low: 100 })).toBe(true)
    expect(keeps({ comparison: "between", low: 60, high: 140 })).toBe(true)
    expect(keeps({ comparison: "at-most", high: 100 })).toBe(false)
  })

  it("keeps Unknown values only when told to: a filter never guesses", () => {
    const atMost = row({ comparison: "at-most", high: 8 })
    const unknown = kept([row({ comparison: "unknown" })])
    const kept8 = kept([atMost])
    expect(unknown.length).toBeGreaterThan(0)
    expect(kept8.some((id) => unknown.includes(id))).toBe(false)
    expect(kept([{ ...atMost, keepsUnknown: true }]).sort()).toEqual(
      [...kept8, ...unknown].sort()
    )
  })

  it("between two days: when the section was added", () => {
    expect(
      kept([
        row({
          fact: "added",
          comparison: "between",
          low: "2026-11-01",
          high: "2026-11-30",
        }),
      ])
    ).toEqual(["s-0153", "s-0167"])
  })

  it("at least a year: the edition that first shows the section", () => {
    const ids = kept([
      row({ fact: "first_seen", comparison: "at-least", low: 1937 }),
    ])
    const later = network.sections.filter((s) => {
      const first = firstSeenEditionId(s, editionYears)
      return first !== null && (editionYears.get(first) ?? 0) >= 1937
    })
    expect(ids).toEqual(later.map((s) => s.id))
    expect(ids.length).toBeGreaterThan(0)
  })

  it("at least a year: without the editions' years no section has one", () => {
    const keptWithoutYears = network.sections.filter((s) =>
      sectionMatches(s, {
        ...NO_CRITERIA,
        rows: [row({ fact: "first_seen", comparison: "at-least", low: 1900 })],
        owners: ownersBySection(network),
      })
    )
    expect(keptWithoutYears).toEqual([])
  })

  it("reads a build date as the years it covers", () => {
    const built = {
      ...network.sections[0],
      values: [
        ...network.sections[0].values.filter(
          (v) => v.attribute !== "Build date"
        ),
        { attribute: "Build date", value: "1939 to 1940", proposals: 0 },
      ],
    }
    const keeps = (r: Partial<FilterRow>) =>
      kept([row({ fact: "build_date", ...r })], [built]).length === 1
    expect(keeps({ comparison: "at-least", low: 1940 })).toBe(true)
    expect(keeps({ comparison: "at-most", high: 1938 })).toBe(false)
    expect(keeps({ comparison: "between", low: 1935, high: 1939 })).toBe(true)
    // With no build date a section is in no range.
    expect(
      kept(
        [row({ fact: "build_date", comparison: "at-least", low: 1 })],
        [network.sections.find((x) => x.id === "s-0142")!]
      )
    ).toEqual([])
  })
})

describe("a fact's state", () => {
  it("is Unknown, and is cited, from the claim row", () => {
    expect(
      kept([row({ fact: "Diameter", comparison: "unknown" })])
    ).toHaveLength(11)
    expect(kept([row({ fact: "Diameter", comparison: "cited" })])).toHaveLength(
      27
    )
  })

  it("has a proposal waiting on that fact", () => {
    expect(
      kept([row({ fact: "Diameter", comparison: "proposal-waiting" })])
    ).toEqual(["s-0142"])
  })

  it("is never Unknown for a fact Studio always works out", () => {
    expect(kept([row({ fact: "length", comparison: "unknown" })])).toEqual([])
    expect(kept([row({ fact: "length", comparison: "cited" })])).toHaveLength(
      38
    )
  })

  it("asks nothing of a fact the section has no row for", () => {
    expect(kept([row({ fact: "Voltage", comparison: "unknown" })])).toEqual([])
    expect(kept([row({ fact: "Voltage", comparison: "cited" })])).toEqual([])
  })
})

describe("whether a row can apply", () => {
  it("needs a value, or both ends of a range", () => {
    expect(rowState(row({}))).toBe("needs-value")
    expect(rowState(row({ comparison: "contains", values: [" "] }))).toBe(
      "needs-value"
    )
    expect(rowState(row({ comparison: "at-least" }))).toBe("needs-value")
    expect(rowState(row({ comparison: "at-most" }))).toBe("needs-value")
    expect(rowState(row({ comparison: "between", low: 1 }))).toBe("needs-value")
  })

  it("cannot be true when a range's ends are the wrong way round", () => {
    expect(rowState(row({ comparison: "between", low: 50, high: 10 }))).toBe(
      "cannot-be-true"
    )
  })

  it("is whole once it says enough", () => {
    expect(rowState(row({ comparison: "unknown" }))).toBe("whole")
    expect(rowState(row({ values: ["8 in"] }))).toBe("whole")
    expect(rowState(row({ comparison: "at-most", high: 8 }))).toBe("whole")
    expect(rowState(row({ comparison: "between", low: 1, high: 2 }))).toBe(
      "whole"
    )
  })
})

describe("whether anything is asked", () => {
  it("counts a whole row, never one that still needs a value", () => {
    expect(hasCriteria({ ...NO_CRITERIA, rows: [row({})] })).toBe(false)
    expect(
      hasCriteria({ ...NO_CRITERIA, rows: [row({ values: ["8 in"] })] })
    ).toBe(true)
  })
})
