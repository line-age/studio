import { describe, expect, it } from "vitest"

import { testNetwork } from "@/test/network"

import { lookingOf } from "./looking"
import { useStudio } from "./studio-store"

/* What the Agent is told of the screen: counts and words, never an id or a name. */

const state = () => useStudio.getInitialState()

describe("lookingOf", () => {
  it("says how many are selected, the switch and nothing else by default", () => {
    expect(lookingOf(state(), testNetwork(), null)).toEqual({
      selected: 0,
      chosen: "All sections",
      filters: [],
    })
  })

  it("names the rule only while the selection is the one the chat made", () => {
    const selection = new Set(["s-1", "s-2"])
    const chatView = {
      id: "v-1",
      selection,
      rule: "in no group",
      hidden: [],
      before: {} as never,
      after: {} as never,
    }
    expect(
      lookingOf({ ...state(), selection, chatView }, testNetwork(), null)
    ).toMatchObject({ selected: 2, selected_by: "in no group" })
    const changed = { ...state(), selection: new Set(["s-1"]), chatView }
    expect(lookingOf(changed, testNetwork(), null)).not.toHaveProperty(
      "selected_by"
    )
  })

  it("words each filter in force as its chip does, and the search", () => {
    const looking = lookingOf(
      {
        ...state(),
        chosen: { kind: "unplaced" },
        firstSeenEditions: ["ed-1931"],
        lengthFrom: 5,
        lengthTo: 50,
        query: "  alder ",
      },
      testNetwork(),
      null
    )
    expect(looking.chosen).toBe("Unplaced")
    expect(looking.query).toBe("alder")
    expect(looking.filters).toHaveLength(2)
    expect(looking.filters.join(" ")).toContain("1931 edition")
    expect(looking.filters.join(" ")).toContain("5 to 50 km")
  })

  it("never sends a tracer's name or id", () => {
    const looking = lookingOf(
      { ...state(), tracers: ["agent-id-123"] },
      testNetwork(),
      null
    )
    expect(looking.filters).toHaveLength(1)
    expect(looking.filters[0]).not.toContain("agent-id-123")
    expect(looking.filters[0]).toContain("a person chosen in Studio")
  })

  it("words each whole filter row, and leaves out one not applied yet", () => {
    const row = {
      values: [] as string[],
      low: null,
      high: null,
      inAnyGroup: false,
      from: "person" as const,
    }
    const looking = lookingOf(
      {
        ...state(),
        rows: [
          {
            ...row,
            fact: "owner",
            comparison: "is",
            values: ["Alder Gas Co."],
          },
          { ...row, fact: "length", comparison: "at-least", low: 100 },
          {
            ...row,
            fact: "traced_by",
            comparison: "is",
            values: ["agent-id-9"],
          },
          { ...row, fact: "state", comparison: "is" },
        ],
      },
      testNetwork(),
      null
    )
    expect(looking.filters).toEqual([
      "Owner is Alder Gas Co.",
      "Length at least 100",
      "Traced by is a person chosen in Studio",
    ])
  })
})
