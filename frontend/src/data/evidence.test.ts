import { describe, expect, it } from "vitest"

import { testNetwork } from "@/test/network"

import {
  BY_HAND_SOURCE,
  citedCount,
  citationLine,
  confidenceWords,
  featureIdentity,
  findEmbeddedDate,
  formatAsOf,
  formatValid,
  proposedEndsFor,
  roleWords,
  shownBy,
  words,
} from "./evidence"
import { needsDecision } from "./status"

describe("formatValid", () => {
  it("says a period as the source gives it, never a bare year", () => {
    expect(formatValid("../1929-08")).toBe("by August 1929")
    expect(formatValid("/1929")).toBe("by 1929")
    expect(formatValid("1929-08/1931")).toBe("between August 1929 and 1931")
    expect(formatValid("1931/..")).toBe("from 1931")
    expect(formatValid("1931")).toBe("in 1931")
    expect(formatValid("1931-03-04")).toBe("on 4 March 1931")
  })

  it("gives back a form it cannot read rather than guess", () => {
    expect(formatValid("193X")).toBe("193X")
    expect(formatValid("1929-13")).toBe("1929-13")
    expect(formatValid("../..")).toBe("../..")
  })
})

describe("a map's date", () => {
  it("is the last day the date covers", () => {
    expect(formatAsOf("1953")).toBe("as of 31 December 1953")
    expect(formatAsOf("1929-08")).toBe("as of 31 August 1929")
    expect(formatAsOf("1932-02")).toBe("as of 29 February 1932")
    expect(formatAsOf("1929-08-15")).toBe("as of 15 August 1929")
  })
})

describe("what a source does for a claim", () => {
  it("is said in words", () => {
    expect(roleWords("map_shows")).toBe("Shown on")
    expect(roleWords("map_omits")).toBe("Not on")
    expect(roleWords("states")).toBe("States")
    expect(roleWords(undefined)).toBeUndefined()
  })

  it("leads a citation told in one line", () => {
    expect(
      citationLine({
        source: "A map",
        role: "map_shows",
        locator: "grid ref. A-1",
        quote: '"12 IN."',
      })
    ).toBe('"12 IN." Shown on A map, grid ref. A-1.')
    expect(citationLine({ source: "A journal" })).toBe("A journal.")
  })

  it("says a map shows a line by its date, and nothing more", () => {
    expect(
      shownBy({ source: "A map", role: "map_shows", asOf: "1929-08" })
    ).toBe("Shown by August 1929")
    expect(
      shownBy({ source: "A map", role: "map_omits", asOf: "1931" })
    ).toBeNull()
    expect(shownBy({ source: "A map", role: "map_shows" })).toBeNull()
  })
})

describe("a proposed end or cut", () => {
  const line = {
    type: "LineString" as const,
    coordinates: [
      [0, 0],
      [1, 1],
    ] as [number, number][],
  }
  const end = {
    id: "e-1",
    kind: "end" as const,
    otherSectionId: "gone-1",
    score: 0.986,
    proposer: "stitch",
    geometry: line,
    citations: [
      { source: "A map", role: "map_shows" as const, asOf: "1929-08" },
      { source: "A later map", role: "map_omits" as const, asOf: "1931" },
    ],
  }

  it("waits on Last seen when an end, on Geometry when a cut", () => {
    const [section] = testNetwork().sections
    const withEnds = {
      ...section,
      claims: [
        ...section.claims!,
        { attribute: "Last seen", value: null, citations: [], proposals: [] },
        {
          attribute: "Geometry",
          value: "Traced line",
          citations: [{ source: "A map" }],
          proposals: [],
        },
      ],
      proposedEnds: [end, { ...end, id: "e-2", kind: "cut" as const }],
    }
    expect(proposedEndsFor(withEnds, "Last seen").map((e) => e.id)).toEqual([
      "e-1",
    ])
    expect(proposedEndsFor(withEnds, "Geometry").map((e) => e.id)).toEqual([
      "e-2",
    ])
    expect(proposedEndsFor(withEnds, "Owner")).toEqual([])
    expect(needsDecision(section)).toBe(false)
    expect(needsDecision(withEnds)).toBe(true)
  })
})

describe("a citation pop-up's sources", () => {
  it("gives a section with no name its own identity line", () => {
    const [section] = testNetwork().sections
    expect(featureIdentity(section)).toBe("Alder to Birch")
    expect(featureIdentity({ ...section, name: null })).toBe(
      "Unnamed gas section"
    )
  })
})

describe("when a claim was made, and how sure a citation is", () => {
  it("words a confidence as recorded, out of 1", () => {
    expect(confidenceWords(0.8)).toBe("0.8 of 1")
    expect(confidenceWords(1)).toBe("1 of 1")
  })
})

describe("findEmbeddedDate", () => {
  it("reads the words format exactly, day, month or year alone", () => {
    expect(findEmbeddedDate("15 March 1929")).toEqual({
      date: { day: 15, month: 3, year: 1929 },
      remainder: "",
    })
    expect(findEmbeddedDate("March 1929")).toEqual({
      date: { month: 3, year: 1929 },
      remainder: "",
    })
    expect(findEmbeddedDate("1929")).toEqual({
      date: { year: 1929 },
      remainder: "",
    })
  })

  it("picks out the first year it finds in text that is not only a date", () => {
    expect(findEmbeddedDate("1929 edition")).toEqual({
      date: { year: 1929 },
      remainder: "edition",
    })
    expect(findEmbeddedDate("as shown, 1931 sheet")).toEqual({
      date: { year: 1931 },
      remainder: "as shown, sheet",
    })
  })

  it("says null when no year can be found at all", () => {
    expect(findEmbeddedDate("Mixed")).toBeNull()
    expect(findEmbeddedDate("")).toBeNull()
  })

  it("round-trips through words for every precision", () => {
    expect(findEmbeddedDate(words({ year: 1929 }))?.date).toEqual({
      year: 1929,
    })
    expect(findEmbeddedDate(words({ year: 1929, month: 3 }))?.date).toEqual({
      year: 1929,
      month: 3,
    })
    expect(
      findEmbeddedDate(words({ year: 1929, month: 3, day: 15 }))?.date
    ).toEqual({ year: 1929, month: 3, day: 15 })
  })
})

describe("citedCount", () => {
  it("counts no source for a value typed by hand", () => {
    expect(citedCount([{ source: BY_HAND_SOURCE }])).toBe(0)
    expect(citedCount([{ source: BY_HAND_SOURCE }, { source: "A map" }])).toBe(
      1
    )
    expect(citedCount(undefined)).toBe(0)
  })
})
