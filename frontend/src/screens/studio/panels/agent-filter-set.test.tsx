import { act, screen } from "@testing-library/react"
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
  it("sets the rule's filter, says how many show and leaves the selection", async () => {
    act(() => useStudio.setState({ selection: new Set(["s-2"]) }))

    const value = await show(view())

    const line =
      "Filters set: First shown by the 1931 edition. 2 sections show."
    expect(screen.getByText(line)).toBeVisible()
    expect(state().firstSeenEditions).toEqual(["ed-1931"])
    expect([...state().selection]).toEqual(["s-2"])
    expect(buttons()).toEqual(["Open filters", "Clear these", "Undo"])
    expect(value.report).toHaveBeenCalledWith("v-1", "done", line)
  })

  it("offers no Undo once the person changed the selection or a filter", async () => {
    await show(view())
    expect(buttons()).toContain("Undo")

    act(() => useStudio.setState({ firstSeenEditions: ["ed-1937"] }))
    expect(buttons()).not.toContain("Undo")
  })

  it("keeps its Undo through its own Clear these", async () => {
    const user = userEvent.setup()
    await show(view())

    await user.click(screen.getByRole("button", { name: "Clear these" }))

    expect(buttons()).toContain("Undo")
  })

  it("moves the switch for a rule the switch says", async () => {
    await show(
      view({
        section_ids: ["s-4"],
        rule: "in no pipeline",
        settings: [IN_NONE],
      })
    )

    expect(
      screen.getByText("Filters set: the switch on Unplaced. 1 section shows.")
    ).toBeVisible()
    expect(state().scope).toBe("unplaced")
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
    expect(
      screen.getByText(
        "Filters set: the switch on Unplaced, First shown by the 1937 edition. 1 section shows."
      )
    ).toBeVisible()

    await user.click(screen.getByRole("button", { name: "Undo" }))

    expect(state().scope).toBe("all")
    expect(state().firstSeenEditions).toEqual([])
    expect(screen.getByText(/Undone\.$/)).toBeVisible()
  })

  it("keeps the person's own filters and says when they narrow it", async () => {
    act(() => state().setScope("unplaced"))

    await show(
      view({
        section_ids: ["s-2", "s-3", "s-4"],
        rule: "first shown on the 1937 map",
        settings: [IN_1937],
      })
    )

    expect(
      screen.getByText(
        "Filters set: First shown by the 1937 edition. 1 section shows."
      )
    ).toBeVisible()
    expect(
      screen.getByText("Your other filters narrow it: 3 match these alone.")
    ).toBeVisible()
    expect(state().scope).toBe("unplaced")
  })

  it("moves the switch to All when it pauses the filter it sets", async () => {
    act(() => state().setScope("pipelines"))

    await show(view())

    expect(
      screen.getByText(
        "Filters set: the switch on All, First shown by the 1931 edition. 2 sections show."
      )
    ).toBeVisible()
    expect(state().scope).toBe("all")
  })

  it("takes away only what it set with Clear these", async () => {
    const user = userEvent.setup()
    act(() => state().setLength(1, null))
    const value = await show(view())

    await user.click(screen.getByRole("button", { name: "Clear these" }))

    expect(state().firstSeenEditions).toEqual([])
    expect(state().lengthFrom).toBe(1)
    expect(
      screen.getByText(
        /^Cleared: First shown by the 1931 edition\. \d sections? shows?\.$/
      )
    ).toBeVisible()
    expect(buttons()).toEqual(["Open filters", "Undo"])
    expect(value.report).toHaveBeenCalledTimes(2)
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

  it("opens the Filters panel", async () => {
    const user = userEvent.setup()
    await show(view())

    await user.click(screen.getByRole("button", { name: "Open filters" }))

    expect(state().filtersOpen).toBe(true)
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

  it("waits for a press while a window is open, and for an answer the thread already held", async () => {
    const user = userEvent.setup()
    act(() =>
      useStudio.setState({
        editing: { kind: "edit-sections", sectionIds: ["s-1"] },
      })
    )
    await show(view())
    expect(screen.getByText(/^Not made: a window is open/)).toBeVisible()
    expect(state().firstSeenEditions).toEqual([])

    act(() => useStudio.setState({ editing: null }))
    await user.click(screen.getByRole("button", { name: "Set the filters" }))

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
