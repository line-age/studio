import { describe, expect, it } from "vitest"

import { testNetwork } from "@/test/network"

import {
  citedCount,
  findEmbeddedDate,
  formatAsOf,
  formatValid,
  goneWords,
  goneYear,
  proposedEndsFor,
  roleWords,
  shortDay,
  yearOf,
} from "./evidence"
import type { ProposedEnd } from "./schema"

/*
 * The words evidence.ts gives at their edges: every form a date, a period, a
 * source and a proposal can take, and what comes back for one Studio cannot
 * read.
 */

describe("formatValid, every form", () => {
  it.each([
    ["1929", "in 1929"],
    [" 1929 ", "in 1929"],
    ["1929-08", "in August 1929"],
    ["1929-08-15", "on 15 August 1929"],
    ...[
      "January",
      "February",
      "March",
      "April",
      "May",
      "June",
      "July",
      "August",
      "September",
      "October",
      "November",
      "December",
    ].map((month, i): [string, string] => [
      `1929-${String(i + 1).padStart(2, "0")}`,
      `in ${month} 1929`,
    ]),
    ["1929-12-01", "on 1 December 1929"],
    ["1929-12-31", "on 31 December 1929"],
    ["1929/1931", "between 1929 and 1931"],
    ["../1931", "by 1931"],
    ["/1931", "by 1931"],
    ["1940/..", "from 1940"],
    ["1940/", "from 1940"],
  ])("reads %j as %j", (valid, said) => {
    expect(formatValid(valid)).toBe(said)
  })

  it.each([
    "1929-13",
    "1929-00",
    "1929-08-32",
    "1929-08-00",
    "1929-08-15x",
    "c. 1929",
    "1929/1930/1931",
    "../..",
    "x/1931",
    "1931/x",
  ])("gives %j back as written", (valid) => {
    expect(formatValid(valid)).toBe(valid)
  })
})

describe("shortDay", () => {
  it("shortens a whole day, and gives back anything less as written", () => {
    expect(shortDay("2026-11-25")).toBe("25 Nov 2026")
    expect(shortDay("2026-01-05")).toBe("5 Jan 2026")
    expect(shortDay("2026-11")).toBe("2026-11")
    expect(shortDay("2026")).toBe("2026")
    expect(shortDay("soon")).toBe("soon")
  })
})

describe("formatAsOf", () => {
  it("is the last day the date covers, a leap year's February included", () => {
    expect(formatAsOf("1953")).toBe("as of 31 December 1953")
    expect(formatAsOf("1952-02")).toBe("as of 29 February 1952")
    expect(formatAsOf("1929-08-15")).toBe("as of 15 August 1929")
    expect(formatAsOf("c. 1950")).toBe("as of c. 1950")
  })
})

describe("roleWords", () => {
  it("words each role, and nothing when none is recorded", () => {
    expect(
      (["map_shows", "map_omits", "states", "confirms"] as const).map(roleWords)
    ).toEqual(["Shown on", "Not on", "States", "Confirms"])
    expect(roleWords(undefined)).toBeUndefined()
  })
})

describe("findEmbeddedDate, at its edges", () => {
  it("reads a whole day or month with spaces around it", () => {
    expect(findEmbeddedDate(" 5 March 1929 ")).toEqual({
      date: { day: 5, month: 3, year: 1929 },
      remainder: "",
    })
    expect(findEmbeddedDate(" December 1931 ")).toEqual({
      date: { month: 12, year: 1931 },
      remainder: "",
    })
  })

  it("reads a year inside other words, and keeps those words tidily", () => {
    expect(findEmbeddedDate("Line, 1929 - rebuilt")).toEqual({
      date: { year: 1929 },
      remainder: "Line, - rebuilt",
    })
    expect(findEmbeddedDate("-, rebuilt  in 2031 .")).toEqual({
      date: { year: 2031 },
      remainder: "rebuilt in",
    })
    expect(findEmbeddedDate("Line 1929,.")).toEqual({
      date: { year: 1929 },
      remainder: "Line",
    })
    expect(findEmbeddedDate("5 March 1929 or so")).toEqual({
      date: { year: 1929 },
      remainder: "5 March or so",
    })
  })

  it("reads only a year of the nineteenth to the twenty-first century", () => {
    expect(findEmbeddedDate("route 1750")).toBeNull()
    expect(findEmbeddedDate("x19291")).toBeNull()
  })
})

describe("yearOf", () => {
  it("is the first four digits, or null", () => {
    expect(yearOf("c. 1931-08")).toBe(1931)
    expect(yearOf("undated")).toBeNull()
    expect(yearOf(null)).toBeNull()
    expect(yearOf(undefined)).toBeNull()
  })
})

const end = (fields: Partial<ProposedEnd>): ProposedEnd => ({
  id: "e-1",
  kind: "end",
  otherSectionId: "gone-1",
  score: 0.5,
  geometry: {
    type: "LineString",
    coordinates: [
      [0, 0],
      [1, 1],
    ],
  },
  citations: [],
  ...fields,
})

describe("proposedEndsFor", () => {
  it("is ends on Last seen, cuts on Geometry, and none on anything else", () => {
    const [section] = testNetwork().sections
    const ends = [end({ id: "a", kind: "end" }), end({ id: "b", kind: "cut" })]
    const s = { ...section, proposedEnds: ends }
    expect(proposedEndsFor(s, "Last seen").map((e) => e.id)).toEqual(["a"])
    expect(proposedEndsFor(s, "Geometry").map((e) => e.id)).toEqual(["b"])
    expect(proposedEndsFor(s, "Owner")).toEqual([])
  })
})

describe("citedCount", () => {
  it("counts every source but a value typed by hand, and none for none", () => {
    expect(citedCount(undefined)).toBe(0)
    expect(
      citedCount([{ source: "Studio edit" }, { source: "A" }, { source: "B" }])
    ).toBe(2)
  })
})

describe("a line traced as gone", () => {
  it("takes its year from the earliest map that leaves it out", () => {
    expect(
      goneYear([
        { role: "map_shows", asOf: "1931" },
        { role: "map_omits", asOf: "1955-06-30" },
        { role: "map_omits", asOf: "1937" },
      ])
    ).toBe(1937)
  })

  it("has no year when no map leaves it out, or the map has no date", () => {
    expect(goneYear([{ role: "map_shows", asOf: "1931" }])).toBeNull()
    expect(goneYear([{ role: "map_omits" }])).toBeNull()
  })

  it("is called by that year, or plainly without one", () => {
    expect(goneWords(1955)).toBe("Line gone by 1955")
    expect(goneWords(null)).toBe("Line traced as gone")
    expect(goneWords(undefined)).toBe("Line traced as gone")
  })
})
