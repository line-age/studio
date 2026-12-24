import { factLabelIn } from "../table/filter-facts"
import { sizeRow } from "@/test/size-row"
import { beforeEach, describe, expect, it } from "vitest"

import { viewChange } from "@/data/agent/answer"
import {
  inScope,
  NO_CRITERIA,
  ownersBySection,
  type Bounds,
  type SectionCriteria,
} from "@/data/derive"
import { wordsOf } from "@/data/network-words"
import { parseNetwork } from "@/data/schema"
import { requiredFor } from "@/data/status"
import { statesBySection } from "@/data/us-states"

import sample from "../../../../public/fixtures/sample.json"
import { filterState, type FilterState } from "../filters"
import { chatViewStands, useStudio } from "../studio-store"
import {
  filtersRefused,
  hiding,
  leaves,
  leavesAlone,
  lookedAt,
  namesOf,
  planFilters,
  sayAllCleared,
  sayFilters,
  sayHidden,
  showing,
} from "../view-change"

/*
 * Freezes the chat's change to the view and its Undo, through the Studio
 * store alone: what a change makes, what Undo puts back (the selection, the
 * switch, the filters and the map), and how long its Undo is offered.
 * Then the pure words and checks the chat's lines are made of, on the
 * invented sample. Expected values are literals seen before the redesign.
 */

const store = () => useStudio.getState()
const stands = () => chatViewStands(store())
const selected = () => [...store().selection].sort()

const BEFORE_VIEW: Bounds = [-98, 36, -97, 37]
const FOUND_AT: Bounds = [-97.9, 36.4, -97.5, 36.7]

beforeEach(() => {
  useStudio.setState(useStudio.getInitialState(), true)
  // The person's view before the chat changed anything.
  store().select(["s-0140"])
  store().setStatus("done")
  store().setScope("unplaced")
  store().setView(BEFORE_VIEW)
})

describe("a change the chat makes", () => {
  it("selects the set it found, with no section in focus for several", () => {
    store().applyChatView({
      id: "vc-1",
      select: ["s-0150", "s-0151"],
      rule: "diameter = 16 in",
    })
    expect(selected()).toEqual(["s-0150", "s-0151"])
    expect(store().selectedSectionId).toBeNull()
    expect(store().selectedPipelineId).toBeNull()
    expect(store().chatView).toMatchObject({
      id: "vc-1",
      rule: "diameter = 16 in",
      hidden: [],
    })
  })

  it("puts the one section it selects in focus", () => {
    store().applyChatView({ id: "vc-1", select: ["s-0152"] })
    expect(store().selectedSectionId).toBe("s-0152")
  })

  it("stops hiding sections by the filters and switch it is given", () => {
    store().applyChatView({
      id: "vc-1",
      select: ["s-0903"],
      show: { status: "all", scope: "all" },
    })
    expect([store().status, store().scope]).toEqual(["all", "all"])
  })

  it("asks the map to go where the set is, quietly unless asked to follow", () => {
    store().applyChatView({ id: "vc-1", select: ["s-0150"], fit: FOUND_AT })
    expect(store().fit).toMatchObject({ bounds: FOUND_AT, follow: false })
    store().applyChatView({ id: "vc-2", fit: FOUND_AT, follow: true })
    expect(store().fit).toMatchObject({ bounds: FOUND_AT, follow: true })
  })

  it("leaves the selection alone when it only moves the map", () => {
    store().applyChatView({ id: "vc-1", fit: FOUND_AT })
    expect(selected()).toEqual(["s-0140"])
    expect(store().chatView?.selection).toBeNull()
  })

  it("stops lighting what a button pointed at", () => {
    store().pointAtMany(["s-0150"])
    store().applyChatView({ id: "vc-1", select: ["s-0150"] })
    expect(store().pointedIds).toBeNull()
  })

  it("keeps the sections found and not on the screen, for Show them", () => {
    store().applyChatView({
      id: "vc-1",
      select: ["s-0900"],
      hidden: ["s-0150"],
    })
    expect(store().chatView?.hidden).toEqual(["s-0150"])
  })
})

describe("its Undo", () => {
  it("puts back the selection, the switch, the filters and the map", () => {
    store().applyChatView({
      id: "vc-1",
      select: ["s-0150", "s-0151"],
      show: { status: "all", scope: "all" },
      fit: FOUND_AT,
    })
    store().undoChatView()
    expect(selected()).toEqual(["s-0140"])
    expect(store().selectedSectionId).toBe("s-0140")
    expect(store().status).toBe("done")
    expect(store().scope).toBe("unplaced")
    expect(store().fit).toMatchObject({
      bounds: BEFORE_VIEW,
      follow: false,
      exact: true,
    })
    expect(store().chatView).toBeNull()
  })

  it("puts back a pipeline selected as a whole", () => {
    store().selectPipeline("p-013", ["s-0146", "s-0147"])
    store().applyChatView({ id: "vc-1", select: ["s-0150"] })
    store().undoChatView()
    expect(store().selectedPipelineId).toBe("p-013")
    expect(selected()).toEqual(["s-0146", "s-0147"])
  })

  it("puts back every filter, not only the ones the change touched", () => {
    store().setRows([sizeRow("8 in")])
    store().setTracers(["tracer-1"])
    const was = filterState(store())
    store().applyChatView({
      id: "vc-1",
      show: { rows: [], tracers: [], status: "all" },
    })
    store().undoChatView()
    expect(filterState(store())).toEqual(was)
  })

  it("does not offer the Ask the Agent bar again for the selection put back", () => {
    store().applyChatView({ id: "vc-1", select: ["s-0150"] })
    store().undoChatView()
    expect(store().agentBarDismissed).toBe(store().selection)
  })

  it("leaves the fact being read open", () => {
    store().selectAttribute("s-0140", "Diameter")
    store().applyChatView({ id: "vc-1", select: ["s-0150"] })
    store().undoChatView()
    expect(store().openFact).toEqual({
      sectionId: "s-0140",
      attribute: "Diameter",
    })
  })

  it("does not move the map when there was no view before", () => {
    useStudio.setState({ view: null, fit: null })
    store().applyChatView({ id: "vc-1", select: ["s-0150"] })
    store().undoChatView()
    expect(store().fit).toBeNull()
  })

  it("does nothing when there is no change to undo", () => {
    const { selection, fit } = store()
    const filters = filterState(store())
    store().undoChatView()
    expect(store().selection).toBe(selection)
    expect(store().fit).toBe(fit)
    expect(filterState(store())).toEqual(filters)
  })

  it("goes back to the view before the answer after its second move", () => {
    store().applyChatView({
      id: "vc-1",
      select: ["s-0900"],
      rule: "unknown owner",
      hidden: ["s-0150"],
    })
    // Show them: the same answer moves again.
    store().applyChatView({
      id: "vc-1",
      select: ["s-0900", "s-0150"],
      show: { status: "all", scope: "all" },
    })
    expect(store().chatView?.rule).toBe("unknown owner")
    expect(store().chatView?.hidden).toEqual([])
    store().undoChatView()
    expect(selected()).toEqual(["s-0140"])
    expect([store().status, store().scope]).toEqual(["done", "unplaced"])
  })

  it("keeps the answer's selection and found-but-hidden when a second move only filters", () => {
    store().applyChatView({
      id: "vc-1",
      select: ["s-0900"],
      rule: "unknown owner",
      hidden: ["s-0150"],
    })
    const made = store().chatView?.selection
    store().applyChatView({ id: "vc-1", show: { status: "not-started" } })
    expect(store().chatView?.selection).toBe(made)
    expect(store().chatView?.hidden).toEqual(["s-0150"])
    expect(store().chatView?.rule).toBe("unknown owner")
  })

  it("starts a new before for another answer's change", () => {
    store().applyChatView({ id: "vc-1", select: ["s-0150"] })
    store().applyChatView({ id: "vc-2", select: ["s-0151"], rule: "next" })
    expect(store().chatView?.selection).toBe(store().selection)
    store().undoChatView()
    expect(selected()).toEqual(["s-0150"])
  })
})

describe("whether its Undo still stands", () => {
  it("is false before the chat changed anything", () => {
    expect(stands()).toBe(false)
  })

  it("is true right after the change", () => {
    store().applyChatView({ id: "vc-1", select: ["s-0150"] })
    expect(stands()).toBe(true)
  })

  it("stays true after the map moves", () => {
    store().applyChatView({ id: "vc-1", select: ["s-0150"] })
    store().setView(FOUND_AT)
    store().requestFit(BEFORE_VIEW, true)
    expect(stands()).toBe(true)
  })

  it("stays true after a filter is set to the value it already has", () => {
    store().applyChatView({ id: "vc-1", select: ["s-0150"] })
    store().setScope("unplaced")
    expect(stands()).toBe(true)
  })

  it("turns false when a list filter is set again to an equal, new list", () => {
    store().setRows([sizeRow("8 in")])
    store().applyChatView({ id: "vc-1", select: ["s-0150"] })
    store().setRows([sizeRow("8 in")])
    expect(stands()).toBe(false)
  })

  it("turns false when the person changes the selection", () => {
    store().applyChatView({ id: "vc-1", select: ["s-0150"] })
    store().addToSelection(["s-0151"])
    expect(stands()).toBe(false)
  })

  it("turns false when the person selects the same sections again", () => {
    store().applyChatView({ id: "vc-1", select: ["s-0150"] })
    store().select(["s-0150"])
    expect(stands()).toBe(false)
  })

  it("turns false when the person changes a filter", () => {
    store().applyChatView({ id: "vc-1", select: ["s-0150"] })
    store().setRows([sizeRow("8 in")])
    expect(stands()).toBe(false)
  })

  it("turns false when the person moves the switch", () => {
    store().applyChatView({ id: "vc-1", select: ["s-0150"] })
    store().setScope("all")
    expect(stands()).toBe(false)
  })

  it("turns false once undone", () => {
    store().applyChatView({ id: "vc-1", select: ["s-0150"] })
    store().undoChatView()
    expect(stands()).toBe(false)
  })

  it("holds for a change that only filtered, until a filter changes", () => {
    store().applyChatView({ id: "vc-1", show: { status: "all" } })
    expect(stands()).toBe(true)
    store().setChangedOnly(true)
    expect(stands()).toBe(false)
  })
})

describe("what the chat's lines are made of, on the sample", () => {
  const network = parseNetwork(sample)
  const words = wordsOf(network)
  const criteria: SectionCriteria = {
    ...NO_CRITERIA,
    owners: ownersBySection(network),
    editionYears: new Map(network.editions.map((e) => [e.id, e.year])),
    statesOf: statesBySection(network.sections),
    rule: requiredFor(words),
    words,
  }
  const byId = new Map(network.sections.map((s) => [s.id, s]))
  const sections = (...ids: string[]) => ids.map((id) => byId.get(id)!)
  const ids = (list: readonly { id: string }[]) => list.map((s) => s.id)
  const chipWords = {
    editionLabel: (id: string) =>
      network.editions.find((e) => e.id === id)?.label ?? id,
    tracerName: (id: string) => id,
    factLabel: factLabelIn(words),
  }
  /** The person's view: done sections, on Unplaced. */
  const state = (): FilterState => filterState(store())
  const switchShows = (id: string) => inScope(byId.get(id)!, state().scope)

  it("names the switch as what hides a section in a pipeline", () => {
    const by = hiding(sections("s-0150"), state(), criteria, switchShows)
    expect([by.scope, by.filters.map((f) => f.key)]).toEqual([true, []])
    expect(showing(by)).toEqual({ scope: "all" })
  })

  it("names only the filter that alone hides a section not started", () => {
    const by = hiding(sections("s-0903"), state(), criteria, switchShows)
    expect([by.scope, by.filters.map((f) => f.key)]).toEqual([
      false,
      ["status"],
    ])
    expect(showing(by)).toEqual({ status: "all" })
  })

  it("says what hides a section in the screen's words", () => {
    const both = hiding(
      sections("s-0150", "s-0903"),
      state(),
      criteria,
      switchShows
    )
    expect(sayHidden("S-0903", both, state(), chipWords)).toBe(
      "S-0903 is hidden by the switch on Unplaced and the filter Done."
    )
    expect(
      sayHidden("S-0903", { scope: false, filters: [] }, state(), chipWords)
    ).toBe("S-0903 is on the screen.")
  })

  it("leaves what the screen shows, and what a plan's filters leave alone", () => {
    expect(ids(leaves(state(), network.sections, criteria))).toEqual([])
    store().setStatus("done")
    expect(ids(leaves(state(), network.sections, criteria))).toEqual([
      "s-0900",
      "s-0901",
      "s-0902",
      "s-0903",
      "s-0905",
    ])
    expect(
      ids(
        leavesAlone(
          { rows: [sizeRow("6 in")] },
          state(),
          network.sections,
          criteria
        )
      )
    ).toEqual(["s-0161", "s-0163", "s-0164", "s-0165"])
  })

  it("sets the filters only when they leave exactly what the rule found", () => {
    const change = viewChange.parse({
      id: "vc-1",
      told: true,
      section_ids: ["s-0161", "s-0163", "s-0164", "s-0165"],
      settings: [{ words: "diameter = 6 in", filter: "size", value: "6 in" }],
    })
    const plan = planFilters(change.settings, network.editions)
    const alone = leavesAlone(plan.set, state(), network.sections, criteria)
    expect(filtersRefused(change, plan, alone, (id) => byId.has(id))).toBeNull()
    const fewer = { ...change, section_ids: ["s-0161"] }
    expect(filtersRefused(fewer, plan, alone, (id) => byId.has(id))).toBe(
      "No filter was set: the filters would show 4 sections, and the rule finds 1. They do not mean the same here."
    )
  })

  it("refuses the filters for a rule with no settings, a part with no filter, or a cut list", () => {
    const base = viewChange.parse({ id: "vc-1", told: true })
    const exists = (id: string) => byId.has(id)
    expect(filtersRefused(base, { set: {}, none: [] }, [], exists)).toBe(
      "No filter was set: the rule names nothing to filter by."
    )
    const settings = [{ words: "built by a railway" }]
    expect(
      filtersRefused(
        { ...base, settings },
        { set: {}, none: ["built by a railway"] },
        [],
        exists
      )
    ).toBe("No filter was set. There is no filter for: built by a railway.")
    expect(
      filtersRefused(
        { ...base, settings, cut_short: true },
        { set: { rows: [sizeRow("6 in")] }, none: [] },
        [],
        exists
      )
    ).toBe(
      "No filter was set: the list of what the rule found was cut short, so the filters could not be checked against it."
    )
  })

  it("names what a plan sets as its chips read, the switch first", () => {
    expect(
      namesOf(
        { scope: "unplaced", rows: [sizeRow("6 in")], states: ["Oklahoma"] },
        state(),
        chipWords
      )
    ).toEqual(["the switch on Unplaced", "Oklahoma", "Diameter is any of 6 in"])
  })

  it("words the lines for filters set and cleared", () => {
    expect(sayFilters(["Diameter 6 in"], 4, 4)).toEqual({
      line: "Filters set: Diameter 6 in. 4 sections show.",
    })
    expect(sayFilters(["Diameter 6 in"], 1, 4, true)).toEqual({
      line: "Filters set: Diameter 6 in. 1 section shows.",
      note: "Your other filters narrow it: 4 match these alone. The list was cut off, so the set may be incomplete.",
    })
    expect(sayAllCleared(true, 38)).toEqual({
      line: "Filters cleared. 38 sections show.",
    })
    expect(sayAllCleared(false, 38)).toEqual({ line: "No filters were set." })
  })

  it("finds a thing named by its code or its name, and a section's pipeline with it", () => {
    const look = (fields: Record<string, string>) =>
      lookedAt({ what: "section", ...fields }, network)
    const byCode = look({ named: "s-0146" })
    expect([byCode.section?.id, byCode.group?.id]).toEqual(["s-0146", "p-013"])
    const byName = look({ named: "the Tolland" })
    expect([byName.section, byName.group?.id]).toEqual([null, "p-013"])
    const attached = look({ section_id: "s-0903" })
    expect([attached.section?.id, attached.group]).toEqual(["s-0903", null])
    const nothing = look({ named: "no such line" })
    expect([nothing.section, nothing.group]).toEqual([null, null])
  })
})
