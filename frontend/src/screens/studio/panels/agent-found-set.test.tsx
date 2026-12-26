import { act, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { AgentStatement, ViewChange } from "@/data/agent/answer"
import { renderInStudio } from "@/test/in-studio"

import { agentBarShown, useStudio } from "../studio-store"
import { AgentCards, type AgentCardsValue } from "./agent-cards"
import { AgentStatementView } from "./agent-statement"

/*
 * A change to the view the Agent sent (Figma section 33): told to, it is made
 * once when its answer arrives; asked, it is a button. Only what the screen
 * shows is selected. On the invented test network: North line (p-1) holds
 * s-1 and s-2, South line (p-2) holds s-3 and s-5; s-4 is in no pipeline.
 */

const view = (fields: Partial<ViewChange> = {}): AgentStatement => ({
  kind: "view_change",
  text: "Found 3 sections in Calder County, for Studio to select.",
  refs: [],
  view: {
    id: "v-1",
    told: true,
    select: "replace",
    section_ids: ["s-1", "s-2", "s-4"],
    rule: "in Calder County",
    cut_short: false,
    parts: [],
    settings: [],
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

const selected = () => [...useStudio.getState().selection].sort()

beforeEach(() => {
  useStudio.setState(useStudio.getInitialState(), true)
})

describe("told to select", () => {
  it("selects the found set at once, says so and moves the map to it", async () => {
    const value = await show(view())

    expect(selected()).toEqual(["s-1", "s-2", "s-4"])
    expect(
      screen.getByText("Selected 3 sections: in Calder County.")
    ).toBeVisible()
    expect(useStudio.getState().fit).toMatchObject({ follow: false })
    expect(value.report).toHaveBeenCalledWith(
      "v-1",
      "done",
      "Selected 3 sections: in Calder County."
    )
  })

  it("puts the rule on the map's bar, until the selection changes", async () => {
    await show(view())

    const s = useStudio.getState()
    expect(agentBarShown(s)).toBe(true)
    expect(s.chatView).toMatchObject({ rule: "in Calder County" })
  })

  it("Undo puts the selection and the map back, and says so", async () => {
    useStudio.setState({ selection: new Set(["s-3"]), view: [1, 2, 3, 4] })
    const value = await show(view())

    await userEvent.click(screen.getByRole("button", { name: "Undo" }))

    expect(selected()).toEqual(["s-3"])
    expect(useStudio.getState().fit).toMatchObject({
      bounds: [1, 2, 3, 4],
      exact: true,
    })
    expect(
      screen.getByText("Selected 3 sections: in Calder County. Undone.")
    ).toBeVisible()
    expect(screen.queryByRole("button")).toBeNull()
    expect(value.report).toHaveBeenLastCalledWith(
      "v-1",
      "undone",
      "Selected 3 sections: in Calder County."
    )
  })

  it("offers no Undo once the person changed the selection", async () => {
    await show(view())

    act(() => useStudio.getState().select(["s-3"]))

    expect(
      screen.getByText("Selected 3 sections: in Calder County.")
    ).toBeVisible()
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull()
  })

  it("selects only what the switch shows, counts the rest, and shows them on a press", async () => {
    useStudio.setState({ scope: "unplaced" })
    const value = await show(view())

    expect(selected()).toEqual(["s-4"])
    expect(
      screen.getByText("Selected 1 section: in Calder County.")
    ).toBeVisible()
    expect(screen.getByText("2 more are hidden by the switch.")).toBeVisible()
    expect(useStudio.getState().scope).toBe("unplaced")

    await userEvent.click(screen.getByRole("button", { name: "Show them" }))

    expect(useStudio.getState().scope).toBe("all")
    expect(selected()).toEqual(["s-1", "s-2", "s-4"])
    expect(
      screen.getByText("Selected 3 sections: in Calder County.")
    ).toBeVisible()
    expect(screen.queryByRole("button", { name: "Show them" })).toBeNull()
    expect(value.report).toHaveBeenCalledTimes(2)
  })

  it("Undo after Show them goes back to the view before the answer", async () => {
    useStudio.setState({ scope: "unplaced", selection: new Set(["s-3"]) })
    await show(view())
    await userEvent.click(screen.getByRole("button", { name: "Show them" }))

    await userEvent.click(screen.getByRole("button", { name: "Undo" }))

    expect(useStudio.getState().scope).toBe("unplaced")
    expect(selected()).toEqual(["s-3"])
  })

  it("clears only the filter in the way", async () => {
    // s-4 is first shown by no edition that the filter names; the length
    // filter passes every section and stays.
    useStudio.setState({
      firstSeenEditions: ["ed-1931"],
      lengthFrom: 0,
      lengthTo: 100000,
    })
    await show(view({ section_ids: ["s-1", "s-2", "s-3", "s-4", "s-5"] }))
    const before = selected()
    expect(before.length).toBeGreaterThan(0)
    expect(before.length).toBeLessThan(5)
    expect(screen.getByText(/hidden by your filters\.$/)).toBeVisible()

    await userEvent.click(screen.getByRole("button", { name: "Show them" }))

    const s = useStudio.getState()
    expect(s.firstSeenEditions).toEqual([])
    expect([s.lengthFrom, s.lengthTo]).toEqual([0, 100000])
    expect(selected()).toHaveLength(5)
  })

  it("keeps the selection when all of the found is hidden", async () => {
    useStudio.setState({ scope: "unplaced", selection: new Set(["s-3"]) })
    await show(view({ section_ids: ["s-1"] }))

    expect(selected()).toEqual(["s-3"])
    expect(
      screen.getByText(
        "Nothing selected: in Calder County. The 1 found is hidden by the switch."
      )
    ).toBeVisible()
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull()
  })

  it("names the left list as what hides the rest, and Show them brings it back to all", async () => {
    useStudio.setState({ chosen: { kind: "pipeline", id: "p-1" } })
    await show(view())

    expect(selected()).toEqual(["s-1", "s-2"])
    expect(
      screen.getByText("1 more is hidden by what the left list shows.")
    ).toBeVisible()

    await userEvent.click(screen.getByRole("button", { name: "Show them" }))

    expect(selected()).toEqual(["s-1", "s-2", "s-4"])
    expect(useStudio.getState().chosen).toEqual({ kind: "all" })
  })

  it("offers Show them when all of the found is hidden", async () => {
    useStudio.setState({ scope: "unplaced" })
    await show(view({ section_ids: ["s-1"] }))
    expect(selected()).toEqual([])

    await userEvent.click(screen.getByRole("button", { name: "Show them" }))

    expect(selected()).toEqual(["s-1"])
    expect(useStudio.getState().scope).toBe("all")
  })

  it("adds to, narrows and takes away from the selection as it is", async () => {
    useStudio.setState({ selection: new Set(["s-3", "s-1"]) })
    await show(view({ select: "add" }))
    expect(selected()).toEqual(["s-1", "s-2", "s-3", "s-4"])
    expect(
      screen.getByText("Added 2: in Calder County. 4 selected.")
    ).toBeVisible()
  })

  it("narrows the selection to the found", async () => {
    useStudio.setState({ selection: new Set(["s-3", "s-1"]) })
    await show(view({ select: "narrow" }))
    expect(selected()).toEqual(["s-1"])
    expect(
      screen.getByText("Kept 1: in Calder County. 1 selected.")
    ).toBeVisible()
  })

  it("takes the found away from the selection", async () => {
    useStudio.setState({ selection: new Set(["s-3", "s-1"]) })
    await show(view({ select: "drop" }))
    expect(selected()).toEqual(["s-3"])
    expect(
      screen.getByText("Took away 1: in Calder County. 1 selected.")
    ).toBeVisible()
  })

  it("is made while a change waits in the Agent: no window holds it back", async () => {
    useStudio.setState({
      editing: { kind: "edit-sections", sectionIds: ["s-1"] },
    })
    await show(view())

    expect(selected()).toEqual(["s-1", "s-2", "s-4"])
  })
  it("is never made for an answer the thread already held", async () => {
    await show(view(), cards({ fresh: () => false }))

    expect(selected()).toEqual([])
    expect(screen.getByRole("button", { name: "Select these 3" })).toBeVisible()
  })

  it("is never made twice, and reads as the thread recorded it", async () => {
    const value = await show(
      view(),
      cards({
        outcome: () => ({
          state: "done",
          detail: "Selected 3 sections: in Calder County.",
        }),
      })
    )

    expect(selected()).toEqual([])
    expect(
      screen.getByText("Selected 3 sections: in Calder County.")
    ).toBeVisible()
    expect(screen.queryByRole("button")).toBeNull()
    expect(value.report).not.toHaveBeenCalled()
  })

  it("reads as undone where the thread says so", async () => {
    await show(
      view(),
      cards({
        outcome: () => ({ state: "undone", detail: "Selected 3 sections." }),
      })
    )

    expect(screen.getByText("Selected 3 sections. Undone.")).toBeVisible()
    expect(selected()).toEqual([])
  })
})

describe("asked", () => {
  it("selects nothing until its button is pressed", async () => {
    useStudio.setState({ selection: new Set(["s-3"]) })
    const value = await show(view({ told: false }))

    expect(selected()).toEqual(["s-3"])
    expect(value.report).not.toHaveBeenCalled()

    await userEvent.click(
      screen.getByRole("button", { name: "Select these 3" })
    )

    expect(selected()).toEqual(["s-1", "s-2", "s-4"])
    expect(
      screen.getByText("Selected 3 sections: in Calder County.")
    ).toBeVisible()
    expect(screen.getByRole("button", { name: "Undo" })).toBeVisible()
  })

  it("counts on its button only what the screen shows, and says the rest", async () => {
    useStudio.setState({ scope: "unplaced" })
    await show(view({ told: false }))

    expect(screen.getByRole("button", { name: "Select these 1" })).toBeVisible()
    expect(screen.getByText("2 more are hidden by the switch.")).toBeVisible()
  })

  it("lights the set on the map while the pointer is on the button", async () => {
    await show(view({ told: false }))
    const button = screen.getByRole("button", { name: "Select these 3" })

    await userEvent.hover(button)
    expect(useStudio.getState().pointedIds).toEqual(["s-1", "s-2", "s-4"])

    await userEvent.unhover(button)
    expect(useStudio.getState().pointedIds).toBeNull()
    expect(selected()).toEqual([])
  })

  it("puts the light out when a press changes nothing", async () => {
    act(() => useStudio.setState({ selection: new Set(["s-1", "s-2", "s-4"]) }))
    await show(view({ told: false }))
    const button = screen.getByRole("button", { name: "Select these 3" })

    await userEvent.hover(button)
    await userEvent.click(button)

    expect(screen.queryByRole("button", { name: "Select these 3" })).toBeNull()
    expect(useStudio.getState().pointedIds).toBeNull()
  })

  it("skips a section not in the data loaded here, and counts it", async () => {
    await show(view({ told: false, section_ids: ["s-1", "gone-1"] }))

    await userEvent.click(
      screen.getByRole("button", { name: "Select these 1" })
    )

    expect(selected()).toEqual(["s-1"])
    expect(
      screen.getByText("1 section found is not in the data loaded here.")
    ).toBeVisible()
  })

  it("offers Show them when all of the set is hidden", async () => {
    useStudio.setState({ scope: "unplaced" })
    await show(view({ told: false, section_ids: ["s-1"] }))

    await userEvent.click(screen.getByRole("button", { name: "Show them" }))

    expect(useStudio.getState().scope).toBe("all")
    expect(selected()).toEqual(["s-1"])
  })
})

describe("nothing found by several rules", () => {
  it("says the rules past three buttons, never drops them", async () => {
    await show(
      view({
        told: false,
        section_ids: [],
        rule: "four rules",
        parts: [
          { words: "rule one", section_ids: ["s-1"] },
          { words: "rule two", section_ids: ["s-2"] },
          { words: "rule three", section_ids: ["s-3"] },
          { words: "rule four", section_ids: ["s-4"] },
        ],
      })
    )

    expect(screen.getAllByRole("button")).toHaveLength(3)
    expect(
      screen.getByText("1 more rule finds sections alone: ask for it by name.")
    ).toBeVisible()
  })

  it("says so and offers each rule alone", async () => {
    useStudio.setState({ selection: new Set(["s-3"]) })
    await show(
      view({
        section_ids: [],
        rule: "in Calder County and first shown on the 1800 map",
        parts: [
          { words: "in Calder County", section_ids: ["s-1", "s-2"] },
          { words: "first shown on the 1800 map", section_ids: [] },
        ],
      })
    )

    expect(selected()).toEqual(["s-3"])
    expect(
      screen.getByText(
        "No sections found: in Calder County and first shown on the 1800 map. The selection is kept."
      )
    ).toBeVisible()
    expect(screen.getAllByRole("button")).toHaveLength(1)

    await userEvent.click(
      screen.getByRole("button", { name: "In Calder County: select 2" })
    )

    expect(selected()).toEqual(["s-1", "s-2"])
    expect(
      screen.getByText("Selected 2 sections: in Calder County.")
    ).toBeVisible()
  })

  it("says a rule that finds only what is selected already, with nothing to undo", async () => {
    useStudio.setState({ selection: new Set(["s-4"]) })
    const value = await show(
      view({
        told: false,
        section_ids: [],
        rule: "in a pipeline and near Alder",
        parts: [
          { words: "in a pipeline", section_ids: ["s-1", "s-2"] },
          { words: "near Alder", section_ids: ["s-4"] },
        ],
      })
    )

    await userEvent.click(
      screen.getByRole("button", { name: "Near Alder: select 1" })
    )

    expect(selected()).toEqual(["s-4"])
    expect(
      screen.getByText("Already selected, all 1: near Alder.")
    ).toBeVisible()
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull()
    expect(useStudio.getState().chatView).toBeNull()
    expect(value.report).toHaveBeenCalledWith(
      "v-1",
      "done",
      "Already selected, all 1: near Alder."
    )
  })
})

describe("moving the map", () => {
  it("goes to a place's bounds, and Undo goes back", async () => {
    useStudio.setState({ view: [1, 2, 3, 4] })
    const value = await show(
      view({
        select: null,
        section_ids: [],
        rule: "",
        fit: {
          place: "Calder County",
          bounds: [-103, 33, -94, 37],
          section_ids: [],
          selection: false,
        },
      })
    )

    expect(useStudio.getState().fit).toMatchObject({
      bounds: [-103, 33, -94, 37],
      follow: true,
    })
    expect(screen.getByText("Moved the map to Calder County.")).toBeVisible()
    expect(value.report).toHaveBeenCalledWith(
      "v-1",
      "done",
      "Moved the map to Calder County."
    )

    await userEvent.click(screen.getByRole("button", { name: "Undo" }))

    expect(useStudio.getState().fit).toMatchObject({ bounds: [1, 2, 3, 4] })
  })

  it("offers no Undo once the person changed the selection or a filter", async () => {
    await show(
      view({
        select: null,
        section_ids: [],
        rule: "",
        fit: {
          place: "Calder County",
          bounds: [-103, 33, -94, 37],
          section_ids: [],
          selection: false,
        },
      })
    )
    expect(screen.getByRole("button", { name: "Undo" })).toBeVisible()

    act(() => useStudio.setState({ selection: new Set(["s-2"]) }))
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull()
  })

  it("goes to what is attached, or to the selection", async () => {
    await show(
      view({
        select: null,
        section_ids: [],
        fit: { section_ids: ["s-1"], selection: false },
      })
    )
    expect(screen.getByText("Moved the map to what is attached.")).toBeVisible()
    expect(useStudio.getState().fit).not.toBeNull()
  })

  it("stays when nothing is selected to go to", async () => {
    await show(
      view({
        select: null,
        section_ids: [],
        fit: { section_ids: [], selection: true },
      })
    )

    expect(
      screen.getByText("Nothing is selected to move the map to.")
    ).toBeVisible()
    expect(useStudio.getState().fit).toBeNull()
  })

  it("goes to a group's sections", async () => {
    await show(
      view({
        select: null,
        section_ids: [],
        fit: { section_ids: [], pipeline_id: "p-1", selection: false },
      })
    )

    expect(useStudio.getState().fit).not.toBeNull()
  })
})
