import { sizeRow } from "@/test/size-row"
import { describe, expect, it } from "vitest"

import { testNetwork } from "@/test/network"

import {
  boundsOf,
  companiesNamed,
  filtersRefused,
  fitBounds,
  groupNamed,
  matchCompanies,
  holds,
  landing,
  namesOf,
  planFilters,
  planSelect,
  saySelect,
  showing,
  type Hiding,
} from "./view-change"

/*
 * What a found set does to the selection, and what the chat says of it. The
 * counts a person reads are Studio's: only sections the screen shows are
 * selected, and the rest are counted.
 */

const all = () => true
const shown =
  (...ids: string[]) =>
  (id: string) =>
    ids.includes(id)
const nothing: Hiding = { scope: false, filters: [] }
const RULE = "in Calder County"

describe("planSelect", () => {
  it("replaces the selection with what is found and on the screen", () => {
    const planned = planSelect(
      "replace",
      ["a", "b", "c", "x"],
      new Set(["z"]),
      (id) => id !== "x",
      shown("a", "b")
    )
    expect(planned).toEqual({
      next: ["a", "b"],
      took: 2,
      total: 2,
      hidden: ["c"],
      gone: 1,
      already: 0,
    })
  })

  it("keeps the selection when everything found is hidden, or nothing was", () => {
    const hidden = planSelect("replace", ["a"], new Set(["z"]), all, shown())
    expect(hidden).toMatchObject({ next: null, total: 1, hidden: ["a"] })
    const none = planSelect("replace", [], new Set(["z"]), all, all)
    expect(none).toMatchObject({ next: null, took: 0, hidden: [] })
  })

  it("keeps the selection when what is found and shown is the selection already", () => {
    const same = planSelect(
      "replace",
      ["a", "b", "x"],
      new Set(["b", "a"]),
      (id) => id !== "x",
      all
    )
    expect(same).toEqual({
      next: null,
      took: 0,
      total: 2,
      hidden: [],
      gone: 1,
      already: 2,
    })
    // One more, or one fewer, is a change.
    expect(
      planSelect("replace", ["a"], new Set(["a", "b"]), all, all).next
    ).toEqual(["a"])
    expect(
      planSelect("replace", ["a", "b"], new Set(["a"]), all, all).next
    ).toEqual(["a", "b"])
  })

  it("adds only what is on the screen and not selected yet", () => {
    const planned = planSelect(
      "add",
      ["a", "b", "c"],
      new Set(["a"]),
      all,
      shown("a", "b")
    )
    expect(planned).toMatchObject({
      next: ["a", "b"],
      took: 1,
      total: 2,
      hidden: ["c"],
      already: 1,
    })
  })

  it("adds nothing when all of it is selected already", () => {
    const planned = planSelect("add", ["a"], new Set(["a", "b"]), all, all)
    expect(planned).toMatchObject({ next: null, already: 1, total: 2 })
  })

  it("narrows the selection as it is, on the screen or not", () => {
    const planned = planSelect(
      "narrow",
      ["a", "c"],
      new Set(["a", "b"]),
      all,
      shown()
    )
    expect(planned).toMatchObject({ next: ["a"], took: 1, total: 1 })
  })

  it("keeps the selection when narrowing would empty it or change nothing", () => {
    const sel = new Set(["a", "b"])
    expect(planSelect("narrow", ["c"], sel, all, all)).toMatchObject({
      next: null,
      took: 0,
    })
    expect(planSelect("narrow", ["a", "b"], sel, all, all)).toMatchObject({
      next: null,
      took: 2,
    })
  })

  it("takes the found away from the selection, or keeps it when none is in it", () => {
    const sel = new Set(["a", "b"])
    expect(planSelect("drop", ["b", "c"], sel, all, all)).toMatchObject({
      next: ["a"],
      took: 1,
      total: 1,
    })
    expect(planSelect("drop", ["c"], sel, all, all)).toMatchObject({
      next: null,
      took: 0,
    })
  })
})

describe("saySelect", () => {
  const plan = (
    mode: Parameters<typeof planSelect>[0],
    found: string[],
    selection: string[],
    on: (id: string) => boolean = all,
    exists: (id: string) => boolean = all
  ) => planSelect(mode, found, new Set(selection), exists, on)

  it("says the count selected first, then what is hidden and by what", () => {
    const by: Hiding = { scope: true, filters: [{ key: "x" } as never] }
    expect(
      saySelect(
        "replace",
        RULE,
        plan("replace", ["a", "b", "c"], [], shown("a")),
        by
      )
    ).toEqual({
      line: "Selected 1 section: in Calder County.",
      note: "2 more are hidden by the switch and your filters.",
    })
  })

  it("names the switch or the filters alone", () => {
    const planned = plan("replace", ["a", "b"], [], shown("a"))
    expect(
      saySelect("replace", RULE, planned, { scope: true, filters: [] }).note
    ).toBe("1 more is hidden by the switch.")
    expect(
      saySelect("replace", RULE, planned, {
        scope: false,
        filters: [{ key: "x" } as never],
      }).note
    ).toBe("1 more is hidden by your filters.")
  })

  it("says each way of adjusting with what changed and the new total", () => {
    expect(
      saySelect("add", RULE, plan("add", ["b"], ["a"]), nothing).line
    ).toBe("Added 1: in Calder County. 2 selected.")
    expect(
      saySelect("narrow", RULE, plan("narrow", ["a"], ["a", "b"]), nothing).line
    ).toBe("Kept 1: in Calder County. 1 selected.")
    expect(
      saySelect("drop", RULE, plan("drop", ["a"], ["a", "b"]), nothing).line
    ).toBe("Took away 1: in Calder County. 1 selected.")
  })

  it("says a replace that finds the selection itself as already selected", () => {
    const said = saySelect(
      "replace",
      RULE,
      plan("replace", ["a"], ["a"]),
      nothing
    )
    expect(said.line).toBe(`Already selected, all 1: ${RULE}.`)
  })

  it("says when nothing was found, and that the selection is kept", () => {
    expect(
      saySelect("replace", RULE, plan("replace", [], ["a"]), nothing)
    ).toEqual({
      line: "No sections found: in Calder County. The selection is kept.",
      kept: true,
    })
  })

  it("says when all of the found is hidden", () => {
    const by: Hiding = { scope: true, filters: [] }
    expect(
      saySelect("replace", RULE, plan("replace", ["a", "b"], [], shown()), by)
        .line
    ).toBe(
      "Nothing selected: in Calder County. All 2 found are hidden by the switch."
    )
    expect(
      saySelect("add", RULE, plan("add", ["a"], ["z"], shown()), by).line
    ).toBe(
      "Nothing added: in Calder County. The 1 found is hidden by the switch."
    )
  })

  it("says when an adjustment changes nothing", () => {
    expect(
      saySelect("add", RULE, plan("add", ["a"], ["a"]), nothing).line
    ).toBe("Already selected, all 1: in Calder County.")
    expect(
      saySelect("narrow", RULE, plan("narrow", ["a", "b"], ["a", "b"]), nothing)
        .line
    ).toBe("All 2 selected sections already match: in Calder County.")
    expect(
      saySelect("narrow", RULE, plan("narrow", ["c"], ["a"]), nothing).line
    ).toBe("Nothing selected matches: in Calder County. The selection is kept.")
    expect(saySelect("drop", RULE, plan("drop", ["c"], []), nothing).line).toBe(
      "Nothing is selected to work on."
    )
  })

  it("says what is not in the data loaded here, and a list that was cut off", () => {
    const planned = plan("replace", ["a", "x"], [], all, (id) => id !== "x")
    expect(saySelect("replace", RULE, planned, nothing, true).note).toBe(
      "1 section found is not in the data loaded here. The list was cut off, so the set may be incomplete."
    )
    const none = plan("replace", ["x", "y"], [], all, () => false)
    expect(saySelect("replace", RULE, none, nothing).note).toBe(
      "2 sections found are not in the data loaded here."
    )
  })

  it("says a cut-off list when nothing was selected, found or hidden", () => {
    const hidden = plan("replace", ["a"], ["z"], shown())
    expect(
      saySelect("replace", RULE, hidden, { scope: true, filters: [] }, true)
    ).toEqual({
      line: "Nothing selected: in Calder County. The 1 found is hidden by the switch.",
      kept: true,
      note: "The list was cut off, so the set may be incomplete.",
    })
    const none = plan("replace", [], ["z"])
    expect(saySelect("replace", RULE, none, nothing, true)).toEqual({
      line: "No sections found: in Calder County. The selection is kept.",
      kept: true,
      note: "The list was cut off, so the set may be incomplete.",
    })
  })

  it("says what the screen shows hides them, when neither the switch nor a filter does", () => {
    // A search, or a hidden line on the map, keeps a section off the screen.
    const hidden = plan("replace", ["a", "b"], [], shown())
    expect(saySelect("replace", RULE, hidden, nothing).line).toBe(
      "Nothing selected: in Calder County. All 2 found are hidden by what the screen shows."
    )
  })
})

describe("showing", () => {
  it("turns off only the filters in the way, and the switch when it hides", () => {
    const by: Hiding = {
      scope: true,
      filters: [{ off: { states: [] } }, { off: { status: "all" } }] as never,
    }
    expect(showing(by)).toEqual({ states: [], status: "all", scope: "all" })
    expect(showing({ scope: false, filters: [] })).toEqual({})
  })
})

describe("where the map goes", () => {
  const byId = new Map(testNetwork().sections.map((s) => [s.id, s]))

  it("is a place's bounds as given", () => {
    const fit = {
      bounds: [-103, 33, -94, 37] as [number, number, number, number],
      section_ids: [],
      selection: false,
    }
    expect(fitBounds(fit, byId, new Set(), () => [])).toEqual([
      -103, 33, -94, 37,
    ])
  })

  it("is the box round sections, a group's sections or the selection", () => {
    const one = boundsOf(["s-1"], byId)
    expect(one).not.toBeNull()
    expect(
      fitBounds(
        { section_ids: ["s-1"], selection: false },
        byId,
        new Set(),
        () => []
      )
    ).toEqual(one)
    expect(
      fitBounds(
        { section_ids: [], selection: true },
        byId,
        new Set(["s-1"]),
        () => []
      )
    ).toEqual(one)
    expect(
      fitBounds(
        { section_ids: [], pipeline_id: "p-1", selection: false },
        byId,
        new Set(),
        () => ["s-1"]
      )
    ).toEqual(one)
  })

  it("is nowhere for sections the data does not hold, or none", () => {
    expect(boundsOf(["nope"], byId)).toBeNull()
    expect(
      fitBounds({ section_ids: [], selection: true }, byId, new Set(), () => [])
    ).toBeNull()
  })
})

/*
 * A rule's parts as filters (R47): each sets the state its control would,
 * and a part no filter says is named, never guessed at.
 */
describe("planFilters", () => {
  const editions = [
    { id: "ed-1931", year: 1931, label: "1931 edition" },
    { id: "ed-1937", year: 1937, label: "1937 edition" },
    { id: "ed-1947", year: 1947, label: "1947 edition" },
  ]
  const plan = (...settings: Parameters<typeof planFilters>[0]) =>
    planFilters(settings, editions)

  it("sets a state, a size, a fact not known, a proposal waiting and a proposed end", () => {
    expect(
      plan(
        { words: "in Ohio", filter: "state", value: "Ohio" },
        { words: "of 24 in", filter: "size", value: "24 in" },
        { words: "owned by Alder", filter: "company", value: "Alder Gas Co." },
        { words: "with no known owner", filter: "lacking", value: "owner" },
        { words: "with a proposal waiting", filter: "proposal_waiting" },
        { words: "with an end proposed", filter: "proposed_end" }
      )
    ).toEqual({
      set: {
        states: ["Ohio"],
        rows: [{ ...sizeRow("24 in"), fact: "size", from: "agent" }],
        companies: ["Alder Gas Co."],
        unknownIn: ["Owner"],
        needsDecisionOnly: true,
        proposedEnd: ["end", "cut"],
      },
      none: [],
    })
  })

  it("joins a longer-than and a shorter-than into one length", () => {
    expect(
      plan(
        { words: "longer than 10 km", filter: "length", low: 10 },
        { words: "shorter than 50 km", filter: "length", high: 50 }
      ).set
    ).toEqual({ lengthFrom: 10, lengthTo: 50 })
  })

  it("ticks the editions of the years asked, either end open", () => {
    const first = (low?: number, high?: number) =>
      plan({ words: "w", filter: "first_shown", low, high }).set
        .firstSeenEditions
    expect(first(1937, 1937)).toEqual(["ed-1937"])
    expect(first(1935)).toEqual(["ed-1937", "ed-1947"])
    expect(first(undefined, 1940)).toEqual(["ed-1931", "ed-1937"])
  })

  it("names a part with no filter, a fact Studio has no word for, and a value left out", () => {
    expect(
      plan(
        { words: "near Alder" },
        { words: "with no known gauge", filter: "lacking", value: "gauge-x" },
        { words: "in", filter: "state" },
        { words: "in a group", filter: "pipeline", value: "some" } // words: a key
      )
    ).toEqual({
      set: {},
      none: ["near Alder", "with no known gauge", "in", "in a group"],
    })
  })
})

describe("the chat's filters on the screen", () => {
  const state = {
    scope: "all",
    states: ["Ohio"],
    lengthFrom: 10,
    firstSeenEditions: [],
    rows: [],
  } as unknown as Parameters<typeof holds>[1]

  it("holds while every field it set is as it set it", () => {
    expect(holds({ states: ["Ohio"], lengthFrom: 10 }, state)).toBe(true)
    expect(holds({ states: ["Iowa"] }, state)).toBe(false)
    expect(holds({}, state)).toBe(false)
  })

  it("moves the switch off Pipelines only for a filter that is paused there", () => {
    const onPipelines = { ...state, scope: "pipelines" } as typeof state
    expect(landing({ states: ["Ohio"] }, onPipelines)).toEqual({
      states: ["Ohio"],
      scope: "all",
    })
    expect(landing({ needsDecisionOnly: true }, onPipelines)).toEqual({
      needsDecisionOnly: true,
    })
    expect(landing({ states: ["Ohio"] }, state)).toEqual({ states: ["Ohio"] })
  })
})

/*
 * Version 4: a setting carries the filter row it means. It lands as a row
 * marked from the Agent, beside the person's own.
 */
describe("the Agent's filter rows", () => {
  const owner = {
    words: "owned by Alder Gas",
    filter: "company" as const,
    value: "Alder Gas",
    fact: "owner",
    comparison: "is" as const,
    values: ["Alder Gas"],
  }
  const mine = {
    fact: "state",
    comparison: "any-of" as const,
    values: ["Ohio"],
    low: null,
    high: null,
    inAnyGroup: false,
    from: "person" as const,
  }
  const theirs = {
    fact: "owner",
    comparison: "is" as const,
    values: ["Alder Gas"],
    low: null,
    high: null,
    inAnyGroup: false,
    from: "agent" as const,
  }

  it("lands as a row from the Agent, not as the old filter", () => {
    expect(planFilters([owner], [])).toEqual({
      set: { rows: [theirs] },
      none: [],
    })
  })

  it("lands a claim waiting for review as that filter, which turns the table to claims", () => {
    const waiting = {
      words: "with a claim waiting for review",
      filter: "proposal_waiting" as const,
      fact: "*",
      comparison: "proposal-waiting" as const,
    }
    expect(planFilters([waiting], [])).toEqual({
      set: { needsDecisionOnly: true },
      none: [],
    })
  })

  it("keeps a part the Agent kept as the old filter, or names it", () => {
    expect(
      planFilters(
        [{ ...owner, kept: "Studio has no filter for a value that is known." }],
        []
      ).set
    ).toEqual({ companies: ["Alder Gas"] })
  })

  it("joins the person's own rows and never replaces them", () => {
    const state = { scope: "all", rows: [mine] } as unknown as Parameters<
      typeof landing
    >[1]
    expect(landing({ rows: [theirs] }, state)).toEqual({ rows: [mine, theirs] })
  })

  it("names only the rows it set, never the person's own", () => {
    const state = { scope: "all", rows: [mine] } as unknown as Parameters<
      typeof landing
    >[1]
    const words = {
      editionLabel: (id: string) => id,
      tracerName: (id: string) => id,
    }
    const named = namesOf(landing({ rows: [theirs] }, state), state, words)
    expect(named).toHaveLength(1)
    expect(named[0]).toMatch(/Alder Gas/)
  })

  it("holds while its rows are there, beside the person's", () => {
    const state = { rows: [mine, theirs] } as unknown as Parameters<
      typeof holds
    >[1]
    expect(holds({ rows: [theirs] }, state)).toBe(true)
    expect(holds({ rows: [theirs] }, { ...state, rows: [mine] })).toBe(false)
  })
})

describe("groupNamed", () => {
  const { pipelines } = testNetwork()

  it("finds the group by its id, or by its code or name in the person's words", () => {
    expect(groupNamed(pipelines, "p-2", null)?.name).toBe("South line")
    expect(groupNamed(pipelines, null, "the North line")?.id).toBe("p-1")
    expect(groupNamed(pipelines, null, "p-002")?.id).toBe("p-2")
  })

  it("finds none when nothing names one", () => {
    expect(groupNamed(pipelines, null, null)).toBeNull()
    expect(groupNamed(pipelines, null, "West line")).toBeNull()
    expect(groupNamed(pipelines, "p-9", null)).toBeNull()
  })
})

describe("companiesNamed", () => {
  const HELD = [
    "Alder Gas Co.",
    "Alder Fuel Co.",
    "Alderton Power",
    "Yew Fuel Co.",
  ]

  it("takes the name the words are, whatever the case, before any it is part of", () => {
    expect(companiesNamed("the alder gas co.", HELD)).toEqual(["Alder Gas Co."])
    expect(companiesNamed("Yew  Fuel Co.", HELD)).toEqual(["Yew Fuel Co."])
  })

  it("takes every name the words are whole words of, never part of a word", () => {
    expect(companiesNamed("Alderton", HELD)).toEqual(["Alderton Power"])
    expect(companiesNamed("Alder", HELD)).toEqual([
      "Alder Gas Co.",
      "Alder Fuel Co.",
    ])
    expect(companiesNamed("Fuel Co.", HELD)).toEqual([
      "Alder Fuel Co.",
      "Yew Fuel Co.",
    ])
  })

  it("takes none for words no name holds, or no words", () => {
    expect(companiesNamed("Birch", HELD)).toEqual([])
    expect(companiesNamed("lder", HELD)).toEqual([])
    expect(companiesNamed("  ", HELD)).toEqual([])
  })
})

describe("matchCompanies", () => {
  const plan = (companies?: string[]) => ({
    set: companies ? { companies } : { states: ["Ohio"] },
    none: [],
  })

  it("leaves a plan that sets no company as it is", () => {
    const p = plan()
    expect(matchCompanies(p, [])).toEqual({ plan: p, refused: null })
  })

  it("puts the one whole name in place of the words", () => {
    expect(matchCompanies(plan(["yew"]), ["Yew Fuel Co."])).toEqual({
      plan: { set: { companies: ["Yew Fuel Co."] }, none: [] },
      refused: null,
    })
  })

  it("refuses when the words name several or none", () => {
    expect(
      matchCompanies(plan(["Co."]), ["Alder Gas Co.", "Yew Fuel Co."]).refused
    ).toBe(
      "No filter was set: Co. could be 2 companies here (Alder Gas Co., Yew Fuel Co.). Say which one."
    )
    expect(matchCompanies(plan(["Birch"]), ["Yew Fuel Co."]).refused).toBe(
      "No filter was set: no company here is called Birch."
    )
  })
})

describe("filtersRefused, with no set found", () => {
  const setting = { words: "in Ohio", filter: "state" as const, value: "Ohio" }

  it("skips the check against a found set, and a cut-off list", () => {
    const change = {
      settings: [setting],
      section_ids: [],
      cut_short: true,
      found: false,
    }
    expect(
      filtersRefused(
        change,
        { set: { states: ["Ohio"] }, none: [] },
        [],
        () => true
      )
    ).toBeNull()
  })

  it("still refuses a rule that names nothing, or a part no filter says", () => {
    const change = {
      settings: [],
      section_ids: [],
      cut_short: false,
      found: false,
    }
    expect(filtersRefused(change, { set: {}, none: [] }, [], () => true)).toBe(
      "No filter was set: the rule names nothing to filter by."
    )
    expect(
      filtersRefused(
        { ...change, settings: [setting] },
        { set: {}, none: ["near Alder"] },
        [],
        () => true
      )
    ).toBe("No filter was set. There is no filter for: near Alder.")
  })
})
