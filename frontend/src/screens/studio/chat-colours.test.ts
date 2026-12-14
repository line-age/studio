import { describe, expect, it } from "vitest"

import type { ViewChange } from "@/data/agent/answer"
import { wordsOf } from "@/data/network-words"
import { testNetwork } from "@/test/network"

import {
  askedNote,
  colourByGroups,
  colourCss,
  colourOneSet,
  pipelineColours,
  planColour,
  SET_COLOURS,
  TOKEN_OF,
} from "./chat-colours"
import { PALETTE } from "./map/pipeline-style"

/*
 * The chat's colours on the map (KTD9, R18): up to six groups a line colour
 * each, past six the five largest and "n more" in the sixth, Unknown its own
 * colour and last; a set
 * in the colour asked for, never the selection's blue. On the invented test network
 * North line is p-1 with s-1 and s-2.
 */

const ids = (n: number, prefix: string) =>
  Array.from({ length: n }, (_, i) => ({ id: `${prefix}-${i}`, group: prefix }))

describe("colouring by groups", () => {
  it("gives up to six groups the map's line colours, by count then name", () => {
    const sections = [
      ...ids(3, "Birch"),
      ...ids(3, "Alder"),
      ...ids(5, "Cedar"),
      ...ids(1, "Dale"),
      ...ids(2, "Elm"),
      ...ids(1, "Fir"),
    ]
    const { legend, colourOf } = colourByGroups(sections, (s) => ({
      id: s.group,
      label: s.group,
    }))
    expect(legend).toEqual([
      { label: "Cedar", count: 5, colour: "pine" },
      { label: "Alder", count: 3, colour: "slate" },
      { label: "Birch", count: 3, colour: "brown" },
      { label: "Elm", count: 2, colour: "rose" },
      { label: "Dale", count: 1, colour: "moss" },
      { label: "Fir", count: 1, colour: "navy" },
    ])
    expect(colourOf.get("Alder-0")).toBe("slate")
  })

  it("past six, folds all but the five largest into n more in the sixth colour, and keeps Unknown last", () => {
    const sections = [
      ...["A", "B", "C", "D", "E"].flatMap((g) => ids(3, g)),
      ...ids(1, "F"),
      ...ids(1, "G"),
      ...ids(2, "none"),
    ]
    const { legend, colourOf, faint } = colourByGroups(
      sections,
      (s) => (s.group === "none" ? null : { id: s.group, label: s.group }),
      "owners"
    )
    expect(legend.slice(5)).toEqual([
      { label: "2 more owners", count: 2, colour: "navy" },
      { label: "Unknown", count: 2, colour: "unknown" },
    ])
    expect(colourOf.get("G-0")).toBe("navy")
    expect(colourOf.get("none-1")).toBe("unknown")
    expect(faint("A-0")).toBe(false)
  })

  it("draws a group's colour as the map's line colour, and a set's as its token", () => {
    expect(colourCss("pine")).toBe(
      PALETTE.find((p) => p.name === "Pine")?.color
    )
    expect(colourCss("red")).toBe("var(--state-rejected)")
  })

  it("never offers the selection's blue for a set", () => {
    expect(SET_COLOURS).not.toContain("chart-1")
  })
})

describe("colouring one set", () => {
  it("colours only its sections, and fades the rest only when asked", () => {
    const set = new Set(["s-1"])
    const faded = colourOneSet(set, "red", "North line", true)
    expect(faded.colourOf.get("s-1")).toBe("red")
    expect(faded.colourOf.has("s-2")).toBe(false)
    expect([faded.faint("s-1"), faded.faint("s-2")]).toEqual([false, true])
    expect(colourOneSet(set, "red", "x", false).faint("s-2")).toBe(false)
    expect(faded.legend).toEqual([
      { label: "North line", count: 1, colour: "red" },
    ])
  })
})

describe("a colour the person named", () => {
  it("says a word the map has no colour for is drawn in the default", () => {
    expect(askedNote("teal", "purple")).toBe(
      "Teal is not one of the map's colours, so it is drawn in purple."
    )
  })

  it("says nothing when the colour asked for is drawn, or none was named", () => {
    expect(askedNote(null, "red")).toBeNull()
    expect(askedNote(undefined, "purple")).toBeNull()
  })
})

describe("the colours a set may be drawn in", () => {
  it("draws each in a token, and never in the selection's blue", () => {
    const sets = [
      "red",
      "green",
      "orange",
      "purple",
      "yellow",
      "chart-2",
      "chart-3",
      "chart-4",
      "chart-5",
    ] as const
    for (const colour of sets) {
      expect(TOKEN_OF[colour]).toMatch(/^--/)
      expect(TOKEN_OF[colour]).not.toBe("--chart-1")
    }
    expect(TOKEN_OF.red).toBe("--state-rejected")
    expect(TOKEN_OF.green).toBe("--state-cited")
    expect(TOKEN_OF.purple).toBe("--state-ai")
  })
})

const change = (fields: Partial<ViewChange>): ViewChange => ({
  id: "v-1",
  told: true,
  section_ids: [],
  rule: "",
  cut_short: false,
  parts: [],
  settings: [],
  ...fields,
})

const set = (fields: Partial<NonNullable<ViewChange["colour_set"]>>) =>
  change({
    colour_set: {
      section_ids: [],
      selection: false,
      colour: "purple",
      fade_others: false,
      ...fields,
    },
  })

describe("what a colouring asks of the screen", () => {
  const network = testNetwork()
  const w = wordsOf(network)
  const none = new Set<string>()

  it("colours by a fact the table groups by", () => {
    expect(
      planColour(change({ colour_by: { fact: "owner" } }), network, none, w)
    ).toEqual({
      colour: { kind: "by", fact: "owner" },
      line: "Coloured the map by owner.",
    })
  })

  it("says when the map cannot colour by a fact", () => {
    const plan = planColour(
      change({ colour_by: { fact: "wall_thickness" } }),
      network,
      none,
      w
    )
    expect(plan).toEqual({
      colour: null,
      line: "The map cannot be coloured by wall thickness.",
    })
  })

  it("colours a pipeline named in words, and says why red is not drawn", () => {
    const plan = planColour(
      set({ named: "the north line", colour: "red", fade_others: true }),
      network,
      none,
      w
    )
    expect(plan.colour).toMatchObject({
      kind: "set",
      label: "North line",
      fade: true,
    })
    expect(plan.colour?.kind === "set" && [...plan.colour.sectionIds]).toEqual([
      "s-1",
      "s-2",
    ])
    expect(plan.line).toBe(
      "Coloured North line red; every other line is faint."
    )
    expect(plan.note).toBeUndefined()
  })

  it("says when no pipeline goes by that name", () => {
    expect(planColour(set({ named: "nowhere" }), network, none, w)).toEqual({
      colour: null,
      line: "I found no pipeline or section by that name.",
    })
  })

  it("colours the selection, or says nothing is selected", () => {
    const plan = planColour(
      set({ selection: true }),
      network,
      new Set(["s-3", "gone"]),
      w
    )
    expect(plan.line).toBe("Coloured the selection purple.")
    expect(plan.colour?.kind === "set" && plan.colour.sectionIds.size).toBe(1)
    expect(planColour(set({ selection: true }), network, none, w)).toEqual({
      colour: null,
      line: "Nothing is selected to colour.",
    })
  })

  it("colours the sections given, only those in the data", () => {
    expect(
      planColour(
        set({ section_ids: ["s-3", "gone"], colour: "chart-3" }),
        network,
        none,
        w
      ).line
    ).toBe("Coloured 1 section slate.")
    expect(
      planColour(set({ section_ids: ["s-3", "s-4"] }), network, none, w).line
    ).toBe("Coloured 2 sections purple.")
    expect(
      planColour(set({ section_ids: ["gone"] }), network, none, w)
    ).toEqual({
      colour: null,
      line: "Those sections are not in the data here.",
    })
  })

  it("colours sections named by code or by name when no pipeline goes by it", () => {
    const one = planColour(set({ named: "section S-0003" }), network, none, w)
    expect(one.colour?.kind === "set" && [...one.colour.sectionIds]).toEqual([
      "s-3",
    ])
    expect(one.line).toBe("Coloured Dale to Elm purple.")
    const two = planColour(
      set({ named: "S-0001 and S-0004", colour: "green" }),
      network,
      none,
      w
    )
    expect(two.line).toBe("Coloured 2 sections green.")
    expect(
      planColour(set({ named: "the section Alder to Birch" }), network, none, w)
        .line
    ).toBe("Coloured Alder to Birch purple.")
    // One name that finds nothing colours nothing, not less.
    expect(
      planColour(set({ named: "S-0001 and S-9999" }), network, none, w).colour
    ).toBeNull()
  })

  it("colours nothing when it asks for neither", () => {
    expect(planColour(change({}), network, none, w)).toEqual({
      colour: null,
      line: "Nothing to colour.",
    })
  })
})

describe("a pipeline's colour off the map", () => {
  const sections = [
    { id: "a", pipelineId: "p-1" },
    { id: "b", pipelineId: "p-1" },
    { id: "c", pipelineId: "p-2" },
    { id: "d", pipelineId: "p-2" },
    { id: "e", pipelineId: null },
  ]

  it("is the chat's colour only where one colour holds for the whole pipeline", () => {
    const by = colourByGroups(sections, (s) =>
      s.id === "d" ? { id: "y", label: "Y" } : { id: "x", label: "X" }
    )
    expect([...pipelineColours(sections, by)]).toEqual([
      ["p-1", PALETTE.find((p) => p.name === "Pine")?.color],
    ])
  })

  it("is none for a pipeline the set covers only in part, and none with no colouring", () => {
    const part = colourOneSet(new Set(["a", "c", "d"]), "red", "x", false)
    expect([...pipelineColours(sections, part)]).toEqual([
      ["p-2", "var(--state-rejected)"],
    ])
    expect(pipelineColours(sections, null).size).toBe(0)
  })
})
