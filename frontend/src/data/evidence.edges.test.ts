import { describe, expect, it } from "vitest"

import { testNetwork } from "@/test/network"

import {
  citedCount,
  PIPELINE_ROW,
  editionWords,
  featureIdentity,
  findEmbeddedDate,
  formatAsOf,
  formatValid,
  groupBySource,
  inheritedWords,
  noQuoteWords,
  periodWords,
  proposedEndsFor,
  proposedEndWords,
  proposedMembershipWords,
  roleWords,
  shortDay,
  sourceKindWords,
  supportsCountFor,
  viewerKindFor,
  yearOf,
} from "./evidence"
import type { Claim, ProposedEnd } from "./schema"
import { shortId } from "./short-id"

/*
 * The words evidence.ts gives at their edges: every form a date, a period, a
 * source and a proposal can take, and what comes back for one Studio cannot
 * read. Written from the mutants Stryker made that no test told apart (the
 * checks plan, R13).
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

describe("periodWords", () => {
  it.each([
    [undefined, "Not stated"],
    ["1929/1935", "1929 to 1935"],
    ["../1931", "By 1931"],
    ["1940/..", "From 1940"],
    ["1939", "1939"],
    ["1929-08-15", "15 August 1929"],
    ["sometime", "sometime"],
  ])("words %j as %j", (valid, said) => {
    expect(periodWords(valid)).toBe(said)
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

describe("editionWords", () => {
  it("is nothing without a date with a year", () => {
    expect(editionWords({ source: "A map" })).toBeUndefined()
    expect(editionWords({ source: "A map", asOf: "undated" })).toBeUndefined()
    expect(editionWords({ source: "A map", asOf: "1953" })).toBe(
      "1953 edition, as of 31 December 1953"
    )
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

describe("proposedEndWords, undated", () => {
  const map = (role: "map_shows" | "map_omits", asOf: string) => ({
    source: "A map",
    role,
    asOf,
  })

  it("says no editions when either map is missing", () => {
    expect(
      proposedEndWords(end({ citations: [map("map_shows", "1929")] }))
    ).toBe(
      "A tool proposes that this section ends. A line traced as gone runs along this whole section. Score 0.50."
    )
    expect(
      proposedEndWords(
        end({ kind: "cut", citations: [map("map_omits", "1931")] })
      )
    ).toBe(
      "A tool proposes to cut this section in two. A line traced as gone runs along part of it: one part would end, the other carry on. Score 0.50."
    )
  })
})

describe("proposedMembershipWords", () => {
  it("names the tool and the pipeline, or says the name is Unknown", () => {
    expect(
      proposedMembershipWords(
        { score: 0.91, proposer: "stitch" },
        { name: "North line", code: "P-12" }
      )
    ).toBe(
      "The stitch tool proposes that this section is part of North line (P-12). Score 0.91. Nobody has confirmed it, so the section is in no pipeline."
    )
    expect(
      proposedMembershipWords({ score: 0.5 }, { name: null, code: "P-12" })
    ).toBe(
      "A tool proposes that this section is part of P-12, whose name is Unknown. Score 0.50. Nobody has confirmed it, so the section is in no pipeline."
    )
  })
})

describe("featureIdentity", () => {
  it("is the section's name, or says it has none", () => {
    const [section] = testNetwork().sections
    expect(featureIdentity({ ...section, name: "Elm spur" })).toBe("Elm spur")
    expect(featureIdentity({ ...section, name: null })).toBe(
      "Unnamed gas section"
    )
  })
})

describe("groupBySource", () => {
  it("keeps one source together by its id, whatever it is called", () => {
    const groups = groupBySource([
      { source: "Journal A", sourceId: "s-1" },
      { source: "Journal B" },
      { source: "Journal A, again", sourceId: "s-1" },
    ])
    expect(groups.map((g) => [g.key, g.source, g.citations.length])).toEqual([
      ["s-1", "Journal A", 2],
      ["Journal B", "Journal B", 1],
    ])
  })
})

describe("viewerKindFor and noQuoteWords", () => {
  it("is web with a url, an archived copy or a passage, else unavailable", () => {
    const at = (fields: object) => viewerKindFor({ source: "S", ...fields })
    expect(at({ url: "https://example.org/a" })).toBe("web")
    expect(at({ archiveUrl: "https://example.org/b" })).toBe("web")
    expect(at({ quote: "laid in 1929" })).toBe("web")
    expect(at({})).toBe("unavailable")
  })

  it("notes no quote only for a scanned map without one", () => {
    expect(noQuoteWords({ source: "M", sourceKind: "map_sheet" })).toBe(
      "No quote, scanned map"
    )
    expect(
      noQuoteWords({ source: "M", sourceKind: "map_sheet", quote: "x" })
    ).toBeUndefined()
    expect(noQuoteWords({ source: "J", sourceKind: "journal" })).toBeUndefined()
  })
})

describe("supportsCountFor", () => {
  const claim = (citations: Claim["citations"]): Claim => ({
    attribute: "Status",
    value: "operational",
    citations,
    proposals: [],
  })

  it("matches by id, else by source and place, never by source alone", () => {
    const claims = [
      claim([{ source: "Map", locator: "B4", id: "c-1" }]),
      claim([{ source: "Map", locator: "B4" }]),
      claim([{ source: "Map", locator: "C7" }]),
      claim([{ source: "Map" }]),
    ]
    expect(supportsCountFor(claims, { source: "Other", id: "c-1" })).toBe(1)
    expect(supportsCountFor(claims, { source: "Map", locator: "B4" })).toBe(1)
    expect(supportsCountFor(claims, { source: "Map" })).toBe(1)
    const both = claim([{ source: "Map", locator: "B4" }, { source: "Atlas" }])
    expect(supportsCountFor([both], { source: "Atlas" })).toBe(1)
  })
})

describe("inheritedWords", () => {
  it("names each feature once, and lists them in words", () => {
    const [a, b, c] = ["f-1", "f-2", "f-3"].map(shortId)
    expect(inheritedWords(["f-1", "f-1"])).toBe(
      `From ${a}, which a person linked to this section: its history. Each stays its own record.`
    )
    expect(inheritedWords(["f-1", "f-2"])).toMatch(`From ${a} and ${b}, which`)
    expect(inheritedWords(["f-1", "f-2", "f-3"])).toMatch(
      `From ${a}, ${b} and ${c}, which`
    )
  })
})

describe("sourceKindWords", () => {
  it.each([
    ["map_sheet", "Map"],
    ["journal", "Journal"],
    ["trade_periodical", "Journal"],
    ["gazette", "Journal"],
    ["magazine_issue", "Journal"],
    ["book", "Source"],
    [undefined, "Source"],
  ])("calls %j %j", (kind, said) => {
    expect(sourceKindWords(kind)).toBe(said)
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

describe("PIPELINE_ROW", () => {
  it("is the row that says which pipeline a section is in", () => {
    expect(PIPELINE_ROW).toBe("Pipeline")
  })
})
