import { describe, expect, it } from "vitest"

import {
  buildDateOf,
  buildSpanOf,
  contradicting,
  contradiction,
  disagreeWords,
  factRow,
  latest,
  overlaps,
  periodOf,
  shownValue,
} from "./facts"

const c = (value: string, valid?: string) => ({ value, valid })

describe("periodOf", () => {
  it.each([
    ["1931", { start: 1931, end: 1931 }],
    ["1931-06", { start: 1931, end: 1931 }],
    ["1931-06-30", { start: 1931, end: 1931 }],
    ["1929/1935", { start: 1929, end: 1935 }],
    ["../1931", { start: -Infinity, end: 1931 }],
    ["/1931", { start: -Infinity, end: 1931 }],
    ["1940/..", { start: 1940, end: Infinity }],
    ["1929-08/1931", { start: 1929, end: 1931 }],
  ])("reads %s", (valid, period) => {
    expect(periodOf(valid)).toEqual(period)
  })

  it.each([
    [undefined],
    [null],
    [""],
    ["../.."],
    ["1935/1929"],
    ["about 1930"],
    ["1931~"],
    ["1929/1931/1935"],
  ])("never guesses a period from %s", (valid) => {
    expect(periodOf(valid)).toBeNull()
  })
})

describe("latest", () => {
  it("puts the claim in force latest first: latest end, then latest start", () => {
    expect(
      latest([
        c("a", "1929/1935"),
        c("b", "1936/1940"),
        c("c", "1931/1940"),
      ]).map((x) => x.value)
    ).toEqual(["b", "c", "a"])
  })

  it("counts an open end as in force latest", () => {
    expect(
      latest([c("a", "1929/1935"), c("b", "1931/..")]).map((x) => x.value)
    ).toEqual(["b", "a"])
  })

  it("puts claims with no readable period after those with one", () => {
    expect(
      latest([c("a"), c("b", "about 1930"), c("c", "1929")]).map((x) => x.value)
    ).toEqual(["c", "a", "b"])
  })

  it("keeps the order given on a tie: written last first", () => {
    expect(
      latest([c("new", "1931"), c("old", "1931")]).map((x) => x.value)
    ).toEqual(["new", "old"])
    expect(latest([c("new"), c("old")]).map((x) => x.value)).toEqual([
      "new",
      "old",
    ])
  })
})

describe("overlaps", () => {
  const p = (valid: string) => periodOf(valid)!
  it.each([
    ["1929/1935", "1932/1940", true],
    ["1929/1935", "1936/1940", false],
    ["1929/1935", "1935/1940", false],
    ["1931", "1931", true],
    ["1932", "1929/1935", true],
    ["1935", "1929/1935", true],
    ["1936", "1929/1935", false],
    ["../1931", "1930/..", true],
  ])("%s and %s: %s", (a, b, expected) => {
    expect(overlaps(p(a), p(b))).toBe(expected)
    expect(overlaps(p(b), p(a))).toBe(expected)
  })
})

describe("contradiction", () => {
  it("finds two values of a one-at-a-time fact whose years overlap, latest first", () => {
    expect(
      contradiction("diameter", [
        c("10 in", "1929/1935"),
        c("8 in", "1932/1940"),
      ])
    ).toEqual([c("8 in", "1932/1940"), c("10 in", "1929/1935")])
  })

  it("finds them when either has no years", () => {
    expect(contradiction("diameter", [c("10 in"), c("8 in", "1932")])).toEqual([
      c("8 in", "1932"),
      c("10 in"),
    ])
    expect(contradiction("operator", [c("A"), c("B")])).not.toBeNull()
  })

  it("is none for history: years that follow each other", () => {
    expect(
      contradiction("operator", [c("A", "1929/1935"), c("B", "1936/1940")])
    ).toBeNull()
  })

  it("is none for a status that began before the one that follows it", () => {
    const began = [c("operational", "1937/.."), c("decommissioned", "1999/..")]
    expect(contradiction("status", began)).toBeNull()
    expect(contradiction("operator", began)).not.toBeNull()
    expect(
      contradiction("status", [
        c("operational", "../1984"),
        c("decommissioned", "1960/.."),
      ])
    ).not.toBeNull()
  })

  it("is none for the same value twice", () => {
    expect(contradiction("diameter", [c("10 in"), c("10 in")])).toBeNull()
  })

  it("is none for a fact store allows several of at once", () => {
    expect(contradiction("owner", [c("A"), c("B")])).toBeNull()
  })

  it("is none for one claim or none", () => {
    expect(contradiction("diameter", [c("10 in")])).toBeNull()
    expect(contradiction("diameter", [])).toBeNull()
  })
})

describe("shownValue", () => {
  it("is Unknown when every value is blank, never an empty field", () => {
    expect(shownValue("operator", [c("")])).toBeNull()
    expect(shownValue("operator", [c("  ")])).toBeNull()
    expect(shownValue("owner", [c(" "), c("A")])).toBe("A")
  })

  it("is the latest claim's value for a one-at-a-time fact", () => {
    expect(
      shownValue("operator", [c("A", "1929/1935"), c("B", "1936/1940")])
    ).toBe("B")
  })

  it("is every owner together, latest first, each once", () => {
    expect(
      shownValue("owner", [c("A", "1929/1935"), c("B", "1931/1940"), c("A")])
    ).toBe("B, A")
  })

  it("is null with no claim", () => {
    expect(shownValue("diameter", [])).toBeNull()
  })
})

describe("disagreeWords", () => {
  it("says the two values, and whether both give years", () => {
    // A fact that takes one value at a time (an owner); diameter is below.
    expect(
      disagreeWords([c("Yew Fuel Co.", "1932"), c("Alder Gas Co.", "1931")])
    ).toBe(
      "Sources disagree: Yew Fuel Co. and Alder Gas Co. hold for the same years."
    )
    expect(disagreeWords([c("Yew Fuel Co.", "1932"), c("Alder Gas Co.")])).toBe(
      "Sources disagree: Yew Fuel Co. and Alder Gas Co., and not both say when."
    )
  })

  it("says a section has one size, whatever the years, for a fact fixed for life", () => {
    expect(
      disagreeWords([c("20 in", "1925"), c("6 in", "1910")], "diameter")
    ).toBe(
      "Sources disagree: 20 in and 6 in. A section has one size for its whole life."
    )
  })
})

describe("contradicting", () => {
  const keys: Record<string, string> = { Operator: "operator", Owner: "owner" }
  const claim = (attribute: string, value: string | null, valid?: string) => ({
    attribute,
    value,
    valid,
  })

  it("marks both claims of a contradicting pair, and nothing else", () => {
    const a = claim("Operator", "Alder Gas Co.", "1929/1935")
    const b = claim("Operator", "Yew Fuel Co.", "1931/1940")
    const owner1 = claim("Owner", "Alder Gas Co.")
    const owner2 = claim("Owner", "Yew Fuel Co.")
    const marked = contradicting([a, b, owner1, owner2], (x) => keys[x])
    expect([...marked.keys()]).toEqual([b, a])
    expect(marked.get(a)).toBe(
      "Sources disagree: Yew Fuel Co. and Alder Gas Co. hold for the same years."
    )
  })

  it("leaves a pipeline's history and its Unknown rows unmarked", () => {
    const marked = contradicting(
      [
        claim("Operator", "Alder Gas Co.", "../1931"),
        claim("Operator", "Yew Fuel Co.", "1936/.."),
        claim("Name", null),
      ],
      (x) => keys[x]
    )
    expect(marked.size).toBe(0)
  })
})

describe("factRow", () => {
  it("shows the section's own value, unmarked when its pipeline agrees", () => {
    expect(
      factRow("owner", [c("alder gas co. ")], [c("Alder Gas Co.")])
    ).toEqual({
      value: "alder gas co. ",
    })
  })

  it("shows the pipeline's value when the section has none of its own", () => {
    expect(factRow("operator", [], [c("Alder Gas Co.")])).toEqual({
      value: "Alder Gas Co.",
      fromPipeline: true,
    })
  })

  it("marks the section's own owner when it is not among the pipeline's", () => {
    expect(
      factRow("owner", [c("Harlow Gas Co.")], [c("Calder Gas Co.")])
    ).toEqual({
      value: "Harlow Gas Co.",
      notice:
        "Differs from the pipeline, which has Calder Gas Co. One of the two may be wrong.",
    })
  })

  it("leaves an owner unmarked when it is one of the pipeline's two", () => {
    expect(
      factRow(
        "owner",
        [c("Yew Fuel Co.")],
        [c("Alder Gas Co."), c("Yew Fuel Co.")]
      ).notice
    ).toBeUndefined()
  })

  it("marks an operator that differs, and says both when it also disagrees", () => {
    const row = factRow("operator", [c("A"), c("B")], [c("C")])
    expect(row.value).toBe("A")
    expect(row.notice).toBe(
      "Differs from the pipeline, which has C. One of the two may be wrong. Sources disagree: A and B, and not both say when."
    )
  })

  it("is Unknown in no pipeline with no claim, and never compares then", () => {
    expect(factRow("owner", [], null)).toEqual({ value: null })
    expect(factRow("owner", [c("A")], null)).toEqual({ value: "A" })
    expect(factRow("owner", [], [])).toEqual({ value: null })
  })
})

describe("buildDateOf", () => {
  const s = (value: string, valid?: string, mapOnly = false) => ({
    value,
    valid,
    mapOnly,
  })

  it.each([
    [
      [s("under_construction", "1939"), s("operational", "1940/..")],
      "1939 to 1940",
    ],
    [[s("under_construction", "1939")], "Under construction in 1939"],
    [[s("operational", "1940")], "In service by 1940"],
    [[s("operational", "../1940")], "In service by 1940"],
    [[s("operational", "about 1940")], "In service, about 1940"],
    [
      [s("under_construction", "1941"), s("operational", "1940")],
      "In service by 1940",
    ],
    [
      [
        s("operational", "1945"),
        s("operational", "1940"),
        s("under_construction", "1938"),
      ],
      "1938 to 1940",
    ],
  ])("reads %j as %s", (claims, words) => {
    expect(buildDateOf(claims)?.value).toBe(words)
  })

  it.each([
    [[s("operational", "1931", true)]],
    [[s("operational")]],
    [[s("proposed", "1930"), s("permitted", "1931")]],
    [[s("maintenance", "1950"), s("decommissioned", "1960")]],
    [[]],
  ])("never fills it from %j", (claims) => {
    expect(buildDateOf(claims)).toBeNull()
  })

  it("says which claims it read", () => {
    const a = s("under_construction", "1939")
    const b = s("operational", "1940")
    expect(buildDateOf([s("decommissioned", "1960"), a, b])?.from).toEqual([
      a,
      b,
    ])
  })
})

describe("buildSpanOf", () => {
  it.each([
    ["1939 to 1940", { from: 1939, to: 1940 }],
    ["In service by 1940", { from: -Infinity, to: 1940 }],
    ["Under construction in 1939", { from: 1939, to: 1939 }],
    ["Completed 1934", { from: 1934, to: 1934 }],
    ["In service, about", null],
    [null, null],
  ])("reads %s", (words, span) => {
    expect(buildSpanOf(words)).toEqual(span)
  })
})
