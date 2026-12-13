import { describe, expect, it } from "vitest"

import { ELECTRIC_WORDS } from "@/data/network-words"

import {
  FILTERS,
  filterState,
  type FilterKey,
  type FilterState,
  type FilterWords,
} from "./filters"
import { useStudio } from "./studio-store"

/*
 * Each filter's chip, word for word, in every form it takes. The screen tests
 * show the chips on the screen; these say exactly what each one reads.
 */

const off = (): FilterState => ({
  ...useStudio.getInitialState(),
  scope: "all",
})

const words: FilterWords = {
  editionLabel: (id) => `${id.slice(3)} edition`,
  tracerName: (id) => `Tracer ${id}`,
}

const chip = (
  key: FilterKey,
  on: Partial<FilterState>,
  given: FilterWords = words
) => {
  const filter = FILTERS.find((f) => f.key === key)
  if (!filter) throw new Error(`no filter ${key}`)
  return filter.chip({ ...off(), ...on }, given)
}

describe("each chip's words", () => {
  it.each<[FilterKey, Partial<FilterState>, string, string]>([
    [
      "status",
      { status: "in-progress" },
      "In progress",
      "Only sections that are in progress.",
    ],
    [
      "needs-decision",
      { needsDecisionOnly: true },
      "Proposals waiting",
      "Only sections with a proposal waiting for a person.",
    ],
    [
      "unknown-in",
      { unknownIn: ["Owner", "Diameter"] },
      "Unknown owner, diameter",
      "Only what has a section where one of these claims is Unknown.",
    ],
    [
      "companies",
      { companies: ["A Gas Co."] },
      "A Gas Co.",
      "Only what has a section owned by A Gas Co..",
    ],
    [
      "companies",
      { companies: ["A Gas Co.", "B Gas Co."] },
      "2 companies",
      "Only what has a section owned by A Gas Co., B Gas Co..",
    ],
    [
      "built",
      { builtFrom: 1930, builtTo: 1940 },
      "Built 1930 to 1940",
      "Only what has a section built in these years. Sections with an Unknown build date are left out.",
    ],
    [
      "built",
      { builtFrom: 1930 },
      "Built 1930 or later",
      "Only what has a section built in these years. Sections with an Unknown build date are left out.",
    ],
    [
      "built",
      { builtTo: 1940 },
      "Built 1940 or earlier",
      "Only what has a section built in these years. Sections with an Unknown build date are left out.",
    ],
    [
      "added",
      { addedFrom: "2026-10-01", addedTo: "2026-10-31" },
      "Added: 1 Oct 2026 to 31 Oct 2026",
      "Only what has a section added to Lineage on these days.",
    ],
    [
      "changed",
      { changedOnly: true },
      "Changed since review",
      "Only sections changed since a person last reviewed them.",
    ],
    [
      "first-shown-by",
      { firstSeenEditions: ["ed-1931"] },
      "First shown by the 1931 edition",
      "Only sections first shown by the 1931 edition.",
    ],
    [
      "first-shown-by",
      { firstSeenEditions: ["ed-1931", "ed-1938"] },
      "First shown by 2 editions",
      "Only sections first shown by the 1931 edition, the 1938 edition.",
    ],
    [
      "traced-by",
      { tracers: ["a1"] },
      "Traced by Tracer a1",
      "Only sections traced by Tracer a1.",
    ],
    [
      "traced-by",
      { tracers: ["a1", "a2"] },
      "Traced by 2 people",
      "Only sections traced by Tracer a1, Tracer a2.",
    ],
    [
      "states",
      { states: ["Georgia"] },
      "Georgia",
      "Only sections that run through Georgia.",
    ],
    [
      "states",
      { states: ["Georgia", "Alabama"] },
      "2 states",
      "Only sections that run through Georgia, Alabama.",
    ],
    [
      "length",
      { lengthFrom: 1200, lengthTo: 3000 },
      "1,200 to 3,000 km",
      "Only sections whose line is this long, measured along the route as traced.",
    ],
    [
      "length",
      { lengthFrom: 5 },
      "5 km or longer",
      "Only sections whose line is this long, measured along the route as traced.",
    ],
    [
      "length",
      { lengthTo: 40 },
      "40 km or shorter",
      "Only sections whose line is this long, measured along the route as traced.",
    ],
    [
      "proposed-end",
      { proposedEnd: ["end", "cut"] },
      "Proposed end: the whole section or part of it",
      "Only sections a tool proposes an end for.",
    ],
    [
      "diameters",
      { diameters: ["6 in", "8 in"] },
      "Diameter 6 in, 8 in",
      "Only sections with one of these cited diameters. Unknown is left out.",
    ],
  ])("%s %j", (key, on, label, hint) => {
    expect(chip(key, on)).toEqual({ label, hint })
  })

  it("names the size fact of the network the screen is on", () => {
    expect(
      chip(
        "diameters",
        { diameters: ["132 kV"] },
        { ...words, size: ELECTRIC_WORDS.size }
      )
    ).toEqual({
      label: "Voltage 132 kV",
      hint: "Only sections with one of these cited voltages. Unknown is left out.",
    })
  })

  it("still reads for a network with no size fact", () => {
    expect(
      chip("diameters", { diameters: ["x"] }, { ...words, size: null })
    ).toEqual({
      label: "Size x",
      hint: "Only sections with one of these cited sizes. Unknown is left out.",
    })
  })
})

describe("filterState", () => {
  it("keeps the fields the filters read, and only those", () => {
    const whole = { ...useStudio.getInitialState(), scope: "all" as const }
    const picked = filterState(whole)
    const keys = Object.keys(picked).sort()
    expect(keys).toEqual(
      [
        "scope",
        "status",
        "needsDecisionOnly",
        "changedOnly",
        "unknownIn",
        "companies",
        "builtFrom",
        "builtTo",
        "addedFrom",
        "addedTo",
        "firstSeenEditions",
        "tracers",
        "states",
        "lengthFrom",
        "lengthTo",
        "proposedEnd",
        "rows",
        "diameters",
      ].sort()
    )
    for (const key of keys) {
      expect(picked[key as keyof FilterState]).toBe(
        whole[key as keyof FilterState]
      )
    }
  })
})
