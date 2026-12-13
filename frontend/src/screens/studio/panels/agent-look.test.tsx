import { act, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { AgentStatement, ViewChange } from "@/data/agent/answer"
import { renderInStudio } from "@/test/in-studio"

import { useStudio } from "../studio-store"
import { AgentCards, type AgentCardsValue } from "./agent-cards"
import { AgentStatementView } from "./agent-statement"

/*
 * Looking from the chat (R54, R55; Figma section 33): the view said back, why
 * a section is not on the screen, and a thing opened to read. On the
 * invented test network: Alder to Birch (S-0001, s-1) is in North line
 * (P-001, p-1) with a cited Diameter; Unnamed section (S-0004, s-4) is in no
 * group and its Diameter is Unknown; s-2 and s-4 are first shown by the 1937
 * edition.
 */

type Look = NonNullable<ViewChange["look"]>

const look = (fields: Look): AgentStatement => ({
  kind: "view_change",
  text: "Told Studio to open it.",
  refs: [],
  view: {
    id: "v-1",
    told: true,
    section_ids: [],
    rule: "",
    cut_short: false,
    parts: [],
    settings: [],
    look: fields,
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

describe("what the screen shows", () => {
  it("is said back as the Agent was told it, with nothing to press", async () => {
    const value = await show(
      look({ what: "view", said: "The switch is on All. No filters are on." })
    )

    expect(
      screen.getByText("The switch is on All. No filters are on.")
    ).toBeVisible()
    expect(buttons()).toEqual([])
    expect(value.report).not.toHaveBeenCalled()
  })
})

describe("why a section is not on the screen", () => {
  it("names the switch that hides it, and Show it clears only what is in the way", async () => {
    const user = userEvent.setup()
    act(() => {
      state().setScope("unplaced")
      state().setFirstSeenEditions(["ed-1931"])
      state().setLength(0, null)
    })
    const value = await show(look({ what: "why_hidden", named: "s-0001" }))
    expect(
      screen.getByText("Alder to Birch is hidden by the switch on Unplaced.")
    ).toBeVisible()
    expect(state().scope).toBe("unplaced")

    await user.click(screen.getByRole("button", { name: "Show it" }))

    expect(state().scope).toBe("all")
    expect(state().firstSeenEditions).toEqual(["ed-1931"])
    expect(state().lengthFrom).toBe(0)
    expect(
      screen.getByText("Alder to Birch is shown: nothing hides it now.")
    ).toBeVisible()
    expect(value.report).toHaveBeenCalledWith(
      "v-1",
      "done",
      "Alder to Birch is shown: nothing hides it now."
    )

    await user.click(screen.getByRole("button", { name: "Undo" }))
    expect(state().scope).toBe("unplaced")
  })

  it("names a filter by its chip", async () => {
    act(() => state().setFirstSeenEditions(["ed-1931"]))

    await show(look({ what: "why_hidden", section_id: "s-4" }))

    expect(
      screen.getByText(
        "Unnamed section is hidden by the filter First shown by the 1931 edition."
      )
    ).toBeVisible()
  })

  it("says so when it is on the screen", async () => {
    await show(look({ what: "why_hidden", named: "Alder to Birch" }))
    expect(screen.getByText("Alder to Birch is on the screen.")).toBeVisible()
    expect(buttons()).toEqual([])
  })

  it("finds no section by words that name none", async () => {
    await show(look({ what: "why_hidden", named: "S-9999" }))

    expect(
      screen.getByText('I found no section called "S-9999".')
    ).toBeVisible()
  })
})

describe("opening a thing to read", () => {
  it("opens a section named by its code, moving the switch when it hides it", async () => {
    act(() => state().setScope("unplaced"))

    const value = await show(look({ what: "section", named: "S-0001" }))

    expect(screen.getByText("Opened Alder to Birch.")).toBeVisible()
    expect(state().selectedSectionId).toBe("s-1")
    expect(state().scope).toBe("all")
    expect(state().fit).not.toBeNull()
    expect(buttons()).toEqual([])
    expect(value.report).toHaveBeenCalledWith(
      "v-1",
      "done",
      "Opened Alder to Birch."
    )
  })

  it("says a filter hides the section it opened, and clears no filter", async () => {
    act(() => state().setFirstSeenEditions(["ed-1931"]))

    await show(look({ what: "section", named: "S-0004" }))

    expect(
      screen.getByText(
        "Opened Unnamed section. Unnamed section is hidden by the filter First shown by the 1931 edition."
      )
    ).toBeVisible()
    expect(state().selectedSectionId).toBe("s-4")
    expect(state().firstSeenEditions).toEqual(["ed-1931"])
  })

  it("opens the attached section by its id", async () => {
    await show(look({ what: "section", section_id: "s-4" }))

    expect(screen.getByText("Opened Unnamed section.")).toBeVisible()
    expect(state().selectedSectionId).toBe("s-4")
  })

  it("opens a group named, with its sections selected", async () => {
    await show(look({ what: "section", named: "the north line" }))

    expect(screen.getByText("Opened North line.")).toBeVisible()
    expect(state().selectedPipelineId).toBe("p-1")
    expect([...state().selection].sort()).toEqual(["s-1", "s-2"])
  })

  it("opens the group an attached section is in", async () => {
    await show(look({ what: "pipeline", section_id: "s-1" }))
    expect(screen.getByText("Opened North line.")).toBeVisible()
  })

  it("says a section is in no group", async () => {
    await show(look({ what: "pipeline", section_id: "s-4" }))

    expect(screen.getByText("Unnamed section is in no pipeline.")).toBeVisible()
    expect(state().selectedPipelineId).toBeNull()
  })

  it("says so when nothing is called that", async () => {
    await show(look({ what: "section", named: "settings" }))
    expect(
      screen.getByText('I found no section or pipeline called "settings".')
    ).toBeVisible()
  })

  it("says so when no group is called that", async () => {
    await show(look({ what: "pipeline", named: "P-999" }))

    expect(
      screen.getByText('I found no pipeline called "P-999".')
    ).toBeVisible()
  })

  it("opens a fact's sources in Details", async () => {
    await show(
      look({ what: "sources", section_id: "s-1", attribute: "diameter" })
    )

    expect(
      screen.getByText("Opened the sources for Diameter of Alder to Birch.")
    ).toBeVisible()
    expect(state().clicked).toEqual({ kind: "section", id: "s-1" })
    expect(state().selectedAttribute).toBe("Diameter")
    expect(state().openedCitation).toBeNull()
  })

  it("opens nothing for a fact that is Unknown with nothing proposed", async () => {
    await show(
      look({ what: "sources", section_id: "s-4", attribute: "diameter" })
    )
    expect(
      screen.getByText(
        "Diameter of Unnamed section is Unknown: it has no sources to open."
      )
    ).toBeVisible()
    expect(state().openedCitation).toBeNull()
  })

  it("says a section has no such fact", async () => {
    await show(
      look({ what: "sources", section_id: "s-1", attribute: "colour" })
    )

    expect(
      screen.getByText('Alder to Birch has no fact called "colour".')
    ).toBeVisible()
  })

  it("opens the Filters panel", async () => {
    await show(look({ what: "filters" }))

    expect(screen.getByText("Opened the filters.")).toBeVisible()
    expect(state().filtersOpen).toBe(true)
  })

  it("opens nothing while a window is open, until pressed after it closes", async () => {
    const user = userEvent.setup()
    act(() =>
      useStudio.setState({
        editing: { kind: "edit-sections", sectionIds: ["s-1"] },
      })
    )
    await show(look({ what: "section", section_id: "s-4" }))
    expect(screen.getByText(/^Not opened: a window is open/)).toBeVisible()
    expect(state().selectedSectionId).toBeNull()

    act(() => useStudio.setState({ editing: null }))
    await user.click(screen.getByRole("button", { name: "Open it" }))

    expect(state().selectedSectionId).toBe("s-4")
  })

  it("opens nothing for an answer the thread already held", async () => {
    await show(
      look({ what: "section", section_id: "s-4" }),
      cards({ fresh: () => false })
    )

    expect(state().selectedSectionId).toBeNull()
    expect(buttons()).toEqual(["Open it"])
  })

  it("reads as past after a reload, from the thread", async () => {
    await show(
      look({ what: "section", section_id: "s-4" }),
      cards({
        fresh: () => false,
        outcome: () => ({ state: "done", detail: "Opened Unnamed section." }),
      })
    )

    expect(screen.getByText("Opened Unnamed section.")).toBeVisible()
    expect(state().selectedSectionId).toBeNull()
    expect(buttons()).toEqual([])
  })
})
