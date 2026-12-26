import { act, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type {
  AgentStatement,
  ViewChange,
  ViewSetting,
} from "@/data/agent/answer"
import { renderInStudio } from "@/test/in-studio"

import { useStudio } from "../studio-store"
import { AgentCards, type AgentCardsValue } from "./agent-cards"
import { AgentStatementView } from "./agent-statement"

/*
 * Filters set from the chat (R46 to R50; Figma section 33). The Agent sends
 * each part of its rule as a filter and the set the rule found; Studio sets
 * the filters only where they leave exactly that set, and never touches the
 * selection. On the invented test network: s-1 and s-5 are first shown
 * by the 1931 edition, s-2, s-3 and s-4 by the 1937 one; s-4 is in no
 * pipeline.
 */

const IN_1931: ViewSetting = {
  words: "first shown on the 1931 map",
  filter: "first_shown",
  low: 1931,
  high: 1931,
}
const IN_1937: ViewSetting = {
  words: "first shown on the 1937 map",
  filter: "first_shown",
  low: 1937,
  high: 1937,
}
const IN_NONE: ViewSetting = {
  words: "in no pipeline",
  filter: "pipeline",
  value: "none",
}

const view = (fields: Partial<ViewChange> = {}): AgentStatement => ({
  kind: "view_change",
  text: "Found 2 sections, for Studio to set its filters to.",
  refs: [],
  view: {
    id: "v-1",
    told: true,
    filter: "set",
    section_ids: ["s-1", "s-5"],
    rule: "first shown on the 1931 map",
    cut_short: false,
    parts: [],
    settings: [IN_1931],
    ...fields,
  },
})

const cards = (more: Partial<AgentCardsValue> = {}): AgentCardsValue => ({
  outcome: () => undefined,
  search: () => undefined,
  report: vi.fn(async () => undefined),
  start: vi.fn(),
  stop: vi.fn(),
  ask: vi.fn(),
  draft: vi.fn(),
  fresh: () => true,
  ...more,
})

async function show(statement: AgentStatement, value = cards()) {
  await renderInStudio(
    <AgentCards value={value}>
      <AgentStatementView
        statement={statement}
        name={() => null}
        open={() => undefined}
      />
    </AgentCards>
  )
  return value
}

const state = () => useStudio.getState()
const buttons = () => screen.queryAllByRole("button").map((b) => b.textContent)

beforeEach(() => {
  useStudio.setState(useStudio.getInitialState(), true)
})

describe("told to filter", () => {
  /** The filter widget the answer is drawn as while what it set stands. */
  const widget = () => screen.getByRole("region", { name: "Filter" })
  const removeButtons = () =>
    within(widget())
      .queryAllByRole("button", { name: /^Remove / })
      .map((b) => b.getAttribute("aria-label"))

  it("names a pipeline filter as its row reads, never an empty list", async () => {
    // Live: "Filter the table to Gas Company" read "Filters set: . 4 sections show."
    const value = await show(
      view({
        section_ids: ["s-1", "s-2"],
        rule: "in North line",
        settings: [
          {
            words: "in North line",
            fact: "pipeline",
            comparison: "is",
            values: ["p-1"],
          },
        ],
      })
    )
    expect(removeButtons()).toEqual(["Remove Pipeline is North line"])
    expect(value.report).toHaveBeenCalledWith(
      "v-1",
      "done",
      "Filters set: Pipeline is North line. 2 sections show."
    )
  })

  it("sets the rule's filter as a widget, counts what shows and leaves the selection", async () => {
    act(() => useStudio.setState({ selection: new Set(["s-2"]) }))

    const value = await show(view())

    expect(state().firstSeenEditions).toEqual(["ed-1931"])
    expect([...state().selection]).toEqual(["s-2"])
    expect(within(widget()).getByText(/^2 of \d+$/)).toBeVisible()
    expect(removeButtons()).toEqual(["Remove First seen is 1931 edition"])
    expect(
      within(widget()).getByText(
        /^2 sections · [\d,]+ km as drawn · all of these$/
      )
    ).toBeVisible()
    expect(buttons()).toEqual([
      "",
      "+ Add a condition",
      "Undo",
      "Open in Filters",
      "Select 2",
    ])
    // The thread keeps the sentence, made here.
    expect(value.report).toHaveBeenCalledWith(
      "v-1",
      "done",
      "Filters set: First shown by the 1931 edition. 2 sections show."
    )
  })

  it("is a line with no Undo once the person changed the selection or a filter", async () => {
    await show(view())
    expect(buttons()).toContain("Undo")

    act(() => useStudio.setState({ firstSeenEditions: ["ed-1937"] }))
    expect(screen.queryByRole("region", { name: "Filter" })).toBeNull()
    expect(
      screen.getByText(
        "Filters set: First shown by the 1931 edition. 2 sections show."
      )
    ).toBeVisible()
    expect(buttons()).not.toContain("Undo")
  })

  it("keeps its Undo through a condition removed in it", async () => {
    const user = userEvent.setup()
    await show(view())

    await user.click(
      screen.getByRole("button", { name: "Remove First seen is 1931 edition" })
    )

    expect(state().firstSeenEditions).toEqual([])
    expect(removeButtons()).toEqual([])
    expect(buttons()).toContain("Undo")
  })

  it("moves the switch for a rule the switch says", async () => {
    const value = await show(
      view({
        section_ids: ["s-4"],
        rule: "in no pipeline",
        settings: [IN_NONE],
      })
    )

    expect(state().scope).toBe("unplaced")
    expect(removeButtons()).toEqual(["Remove Left list on Unplaced"])
    expect(value.report).toHaveBeenCalledWith(
      "v-1",
      "done",
      "Filters set: the switch on Unplaced. 1 section shows."
    )
  })

  it("sets several filters in one move, with one Undo", async () => {
    const user = userEvent.setup()
    await show(
      view({
        section_ids: ["s-4"],
        rule: "first shown on the 1937 map and in no pipeline",
        settings: [IN_1937, IN_NONE],
      })
    )
    expect(removeButtons()).toEqual([
      "Remove Left list on Unplaced",
      "Remove First seen is 1937 edition",
    ])

    await user.click(screen.getByRole("button", { name: "Undo" }))

    expect(state().scope).toBe("all")
    expect(state().firstSeenEditions).toEqual([])
    expect(
      screen.getByText(
        "Filters set: the switch on Unplaced, First shown by the 1937 edition. 1 section shows. Undone."
      )
    ).toBeVisible()
  })

  it("keeps the person's own filters and says when they narrow it", async () => {
    act(() => state().setScope("unplaced"))

    const value = await show(
      view({
        section_ids: ["s-2", "s-3", "s-4"],
        rule: "first shown on the 1937 map",
        settings: [IN_1937],
      })
    )

    expect(state().scope).toBe("unplaced")
    expect(
      within(widget()).getByText(
        /^1 section · [\d,]+ km as drawn · your other filters narrow it: 3 match these alone$/
      )
    ).toBeVisible()
    expect(value.report).toHaveBeenCalledWith(
      "v-1",
      "done",
      "Filters set: First shown by the 1937 edition. 1 section shows. Your other filters narrow it: 3 match these alone."
    )
  })

  it("moves the switch to All when it pauses the filter it sets", async () => {
    act(() => state().setScope("pipelines"))

    await show(view())

    expect(state().scope).toBe("all")
    expect(removeButtons()).toEqual(["Remove First seen is 1931 edition"])
  })

  it("takes away only what it set when its condition is removed", async () => {
    const user = userEvent.setup()
    act(() => state().setLength(1, null))
    await show(view())

    await user.click(
      screen.getByRole("button", { name: "Remove First seen is 1931 edition" })
    )

    expect(state().firstSeenEditions).toEqual([])
    expect(state().lengthFrom).toBe(1)
  })

  it("opens the Filters panel, from the foot and to add a condition", async () => {
    const user = userEvent.setup()
    await show(view())

    await user.click(screen.getByRole("button", { name: "Open in Filters" }))
    expect(state().filtersOpen).toBe(true)

    act(() => state().setFiltersOpen(false))
    await user.click(screen.getByRole("button", { name: "+ Add a condition" }))
    expect(state().filtersOpen).toBe(true)
  })

  it("selects what shows, and Undo puts back the selection and the filters", async () => {
    const user = userEvent.setup()
    await show(view())

    await user.click(screen.getByRole("button", { name: "Select 2" }))
    expect([...state().selection].sort()).toEqual(["s-1", "s-5"])

    await user.click(screen.getByRole("button", { name: "Undo" }))
    expect([...state().selection]).toEqual([])
    expect(state().firstSeenEditions).toEqual([])
  })

  it("says how many are Unknown on the fact and left out, and keeps them in when switched", async () => {
    const user = userEvent.setup()
    await show(
      view({
        section_ids: ["s-1"],
        rule: "diameter at least 10 in",
        settings: [
          {
            words: "diameter at least 10 in",
            fact: "diameter",
            comparison: "at-least",
            low: 10,
          },
        ],
      })
    )
    expect(removeButtons()).toEqual(["Remove Diameter at least 10 in"])
    expect(within(widget()).getByText(/^1 of \d+$/)).toBeVisible()
    const band = within(widget()).getByText(/^Diameter is/)
    expect(band).toHaveTextContent(/Diameter is Unknown on \d+ sections?/)
    expect(
      within(widget()).getByText(/They are left out: a filter never guesses/)
    ).toBeVisible()

    await user.click(
      screen.getByRole("switch", {
        name: "Keep sections with Unknown diameter",
      })
    )

    expect(state().rows[0]?.keepsUnknown).toBe(true)
    expect(within(widget()).getByText(/They are kept in/)).toBeVisible()
    expect(within(widget()).queryByText(/^1 of \d+$/)).toBeNull()
    expect(buttons()).toContain("Undo")
  })

  it("sets nothing when the found list was cut short, and offers the set to select", async () => {
    await show(view({ cut_short: true }))

    expect(
      screen.getByText(
        "No filter was set: the list of what the rule found was cut short, so the filters could not be checked against it."
      )
    ).toBeVisible()
    expect(state().firstSeenEditions).toEqual([])
    expect(buttons()).toContain("Select these 2")
  })

  it("sets nothing where the filter would leave other sections than the rule found", async () => {
    const value = await show(view({ section_ids: ["s-1"] }))

    expect(
      screen.getByText(
        "No filter was set: the filters would show 2 sections, and the rule finds 1. They do not mean the same here."
      )
    ).toBeVisible()
    expect(state().firstSeenEditions).toEqual([])
    expect(buttons()).toEqual(["Select these 1"])
    expect(value.report).not.toHaveBeenCalled()
  })

  it("sets nothing for a rule with a part no filter says, and offers to select", async () => {
    const user = userEvent.setup()
    await show(
      view({
        section_ids: ["s-1", "s-5"],
        rule: "first shown on the 1931 map and within 5 km of Alder",
        settings: [IN_1931, { words: "within 5 km of Alder" }],
      })
    )
    expect(
      screen.getByText(
        "No filter was set. There is no filter for: within 5 km of Alder."
      )
    ).toBeVisible()
    expect(state().firstSeenEditions).toEqual([])

    await user.click(screen.getByRole("button", { name: "Select these 2" }))

    expect([...state().selection].sort()).toEqual(["s-1", "s-5"])
  })

  it("sets nothing for a rule that names nothing", async () => {
    await show(view({ settings: [], rule: "in the network" }))

    expect(
      screen.getByText(
        "No filter was set: the rule names nothing to filter by."
      )
    ).toBeVisible()
  })

  it("has no edition to tick for years no map is of", async () => {
    await show(
      view({
        section_ids: [],
        rule: "first shown on the 1800 map",
        settings: [
          {
            ...IN_1931,
            words: "first shown on the 1800 map",
            low: 1800,
            high: 1800,
          },
        ],
      })
    )

    expect(
      screen.getByText(
        "No filter was set. There is no filter for: first shown on the 1800 map."
      )
    ).toBeVisible()
  })

  it("is made while a change waits in the Agent: no window holds it back", async () => {
    act(() =>
      useStudio.setState({
        editing: { kind: "edit-sections", sectionIds: ["s-1"] },
      })
    )
    await show(view())

    expect(state().firstSeenEditions).toEqual(["ed-1931"])
  })
  it("is not made again for an answer that did not arrive in this visit", async () => {
    await show(view(), cards({ fresh: () => false }))

    expect(state().firstSeenEditions).toEqual([])
    expect(buttons()).toEqual(["Set the filters"])
  })

  it("reads as past after a reload, from the thread", async () => {
    await show(
      view(),
      cards({
        fresh: () => false,
        outcome: () => ({
          state: "done",
          detail: "Filters set: X. 3 sections show.",
        }),
      })
    )

    expect(screen.getByText("Filters set: X. 3 sections show.")).toBeVisible()
    expect(buttons()).toEqual([])
  })
})

describe("told to clear the filters", () => {
  const clear = () =>
    view({ filter: "clear", settings: [], section_ids: [], rule: "" })

  it("turns every filter off, leaves the switch, and Undo puts them back", async () => {
    const user = userEvent.setup()
    act(() => {
      state().setScope("unplaced")
      state().setFirstSeenEditions(["ed-1931"])
    })

    await show(clear())

    expect(screen.getByText("Filters cleared. 1 section shows.")).toBeVisible()
    expect(state().firstSeenEditions).toEqual([])
    expect(state().scope).toBe("unplaced")
    expect(buttons()).toEqual(["Undo"])

    await user.click(screen.getByRole("button", { name: "Undo" }))
    expect(state().firstSeenEditions).toEqual(["ed-1931"])
  })

  it("turns off a filter that is a condition row, and Undo puts it back", async () => {
    const user = userEvent.setup()
    const row = {
      fact: "state",
      comparison: "is" as const,
      values: ["Ohio"],
      low: null,
      high: null,
      inAnyGroup: false,
      from: "agent" as const,
    }
    act(() => state().setRows([row]))

    await show(clear())

    expect(screen.getByText(/^Filters cleared\./)).toBeVisible()
    expect(state().rows).toEqual([])

    await user.click(screen.getByRole("button", { name: "Undo" }))
    expect(state().rows).toEqual([row])
  })

  it("says so when none was set", async () => {
    await show(clear())

    expect(screen.getByText("No filters were set.")).toBeVisible()
  })
})

describe("Filter to these, on a selection the chat made", () => {
  const selectIt = () =>
    view({ filter: null, select: "replace", settings: [IN_1931] })

  it("sets the rule's filters and one Undo puts back the selection and the filters", async () => {
    const user = userEvent.setup()
    await show(selectIt())
    expect([...state().selection].sort()).toEqual(["s-1", "s-5"])

    await user.click(screen.getByRole("button", { name: "Filter to these" }))

    expect(state().firstSeenEditions).toEqual(["ed-1931"])
    expect([...state().selection].sort()).toEqual(["s-1", "s-5"])
    expect(
      screen.getByText(
        "Filters set: First shown by the 1931 edition. 2 sections show."
      )
    ).toBeVisible()
    expect(buttons()).toEqual(["Undo"])

    await user.click(screen.getByRole("button", { name: "Undo" }))
    expect(state().firstSeenEditions).toEqual([])
    expect(state().selection.size).toBe(0)
  })

  it("is not offered where a part of the rule has no filter", async () => {
    await show(
      view({
        filter: null,
        select: "replace",
        settings: [IN_1931, { words: "within 5 km of Alder" }],
      })
    )

    expect(buttons()).toEqual(["Undo"])
  })
})

describe("Filter to these, on a set the chat was asked about", () => {
  const asked = (settings: ViewSetting[]) =>
    view({ told: false, filter: null, select: "replace", settings })

  it("is offered beside Select, and sets the rule's filters without selecting", async () => {
    const user = userEvent.setup()
    await show(asked([IN_1931]))
    expect(state().selection.size).toBe(0)
    expect(buttons()).toEqual(["Select these 2", "Filter to these"])

    await user.click(screen.getByRole("button", { name: "Filter to these" }))

    expect(state().firstSeenEditions).toEqual(["ed-1931"])
    expect(state().selection.size).toBe(0)
  })

  it("is not offered where a part of the rule has no filter", async () => {
    await show(asked([IN_1931, { words: "within 5 km of Alder" }]))

    expect(buttons()).toEqual(["Select these 2"])
  })
})

/*
 * Settings the model named with no set found (plan 2026-12-14-002, U3):
 * nothing to check them against, so Studio sets every catalogue filter they
 * name, and words its own line. A company is matched to the names Studio
 * holds, as whole names; several or none set nothing.
 */
describe("told to filter, with no set found", () => {
  const direct = (settings: ViewSetting[], rule = "the person's words") =>
    view({ found: false, section_ids: [], rule, settings })
  const OWNED_BY = (value: string): ViewSetting => ({
    words: `owned by ${value}`,
    filter: "company",
    value,
  })

  it("sets the filter it names, counts what shows, and Undo puts it back", async () => {
    const user = userEvent.setup()
    const value = await show(direct([IN_1931]))

    expect(state().firstSeenEditions).toEqual(["ed-1931"])
    expect(value.report).toHaveBeenCalledWith(
      "v-1",
      "done",
      "Filters set: First shown by the 1931 edition. 2 sections show."
    )

    await user.click(screen.getByRole("button", { name: "Undo" }))
    expect(state().firstSeenEditions).toEqual([])
  })

  it("sets a filter that leaves more than the Agent would have found", async () => {
    // With a found set of one, this is refused (the frozen case above).
    await show(direct([IN_1937]))

    expect(state().firstSeenEditions).toEqual(["ed-1937"])
  })

  it("still sets nothing for a part no filter says", async () => {
    await show(direct([IN_1931, { words: "within 5 km of Alder" }]))

    expect(
      screen.getByText(
        "No filter was set. There is no filter for: within 5 km of Alder."
      )
    ).toBeVisible()
    expect(state().firstSeenEditions).toEqual([])
  })

  it("matches a company's words to the one whole name Studio holds", async () => {
    const value = await show(direct([OWNED_BY("alder")]))

    expect(state().companies).toEqual(["Alder Gas Co."])
    expect(value.report).toHaveBeenCalledWith(
      "v-1",
      "done",
      expect.stringMatching(
        /^Filters set: .*Alder Gas Co\..* sections? shows?\.$/
      )
    )
  })

  it("sets nothing when the words could be several companies, and says which", async () => {
    const value = await show(direct([OWNED_BY("Co.")]))

    expect(
      screen.getByText(
        "No filter was set: Co. could be 2 companies here (Alder Gas Co., Yew Fuel Co.). Say which one."
      )
    ).toBeVisible()
    expect(state().companies).toEqual([])
    expect(value.report).not.toHaveBeenCalled()
  })

  it("sets nothing when no company here is called that", async () => {
    await show(direct([OWNED_BY("Alderton")]))

    expect(
      screen.getByText("No filter was set: no company here is called Alderton.")
    ).toBeVisible()
    expect(state().companies).toEqual([])
  })
})
