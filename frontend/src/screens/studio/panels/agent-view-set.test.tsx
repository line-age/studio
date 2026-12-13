import { act, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { AgentStatement, ViewChange } from "@/data/agent/answer"
import { renderInStudio } from "@/test/in-studio"

import { useStudio } from "../studio-store"
import { AgentCards, type AgentCardsValue } from "./agent-cards"
import { AgentStatementView } from "./agent-statement"

/*
 * The Agent chooses a set, groups by a fact or styles a pipeline (contract
 * 4, KTD9): made once when its answer arrives, one done line with Undo that
 * puts back only what it changed. On the invented test network North line
 * is p-1.
 */

const view = (fields: Partial<ViewChange>): AgentStatement => ({
  kind: "view_change",
  text: "Told Studio to change the view.",
  refs: [],
  view: {
    id: "v-1",
    told: true,
    section_ids: [],
    rule: "",
    cut_short: false,
    parts: [],
    settings: [],
    ...fields,
  },
})

const cards = (): AgentCardsValue => ({
  outcome: () => undefined,
  search: () => undefined,
  report: vi.fn(async () => undefined),
  start: vi.fn(),
  stop: vi.fn(),
  ask: vi.fn(),
  draft: vi.fn(),
  fresh: () => true,
})

async function show(statement: AgentStatement) {
  const value = cards()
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

beforeEach(() => {
  useStudio.setState(useStudio.getInitialState(), true)
})

describe("the Agent changes what the screen shows", () => {
  it("chooses Unplaced on arrival, and Undo goes back to all", async () => {
    const value = await show(view({ choose: { kind: "unplaced" } }))
    expect(state().chosen).toEqual({ kind: "unplaced" })
    expect(
      screen.getByText("Showing Unplaced: the sections in no pipeline.")
    ).toBeVisible()
    expect(value.report).toHaveBeenCalledWith(
      "v-1",
      "done",
      "Showing Unplaced: the sections in no pipeline."
    )
    await userEvent.click(screen.getByRole("button", { name: "Undo" }))
    expect(state().chosen).toEqual({ kind: "all" })
    expect(screen.getByText(/Undone\.$/)).toBeVisible()
  })

  it("chooses a pipeline by its id, named as the list names it", async () => {
    await show(view({ choose: { kind: "pipeline", pipeline_id: "p-1" } }))
    expect(state().chosen).toEqual({ kind: "pipeline", id: "p-1" })
    expect(screen.getByText("Showing North line.")).toBeVisible()
  })

  it("chooses a pipeline the person named, with nothing attached", async () => {
    await show(
      view({
        choose: { kind: "pipeline", pipeline_id: null, named: "north line" },
      })
    )
    expect(state().chosen).toEqual({ kind: "pipeline", id: "p-1" })
    expect(screen.getByText("Showing North line.")).toBeVisible()
  })

  it("hides a pipeline the person named", async () => {
    await show(
      view({
        style: { pipeline_id: null, named: "the North line", hidden: true },
      })
    )
    expect([...state().hiddenPipelines]).toEqual(["p-1"])
  })

  it("says so, and changes nothing, for a pipeline it does not hold", async () => {
    await show(view({ choose: { kind: "pipeline", pipeline_id: "p-404" } }))
    expect(state().chosen).toEqual({ kind: "all" })
    expect(screen.getByText("I found no pipeline by that name.")).toBeVisible()
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull()
  })

  it("groups by a fact, and none ungroups", async () => {
    await show(view({ group: "first_seen" }))
    expect(state().group).toBe("first_seen")
    expect(screen.getByText("Grouped by First seen.")).toBeVisible()
  })

  it("says the table cannot group by a key it does not have", async () => {
    await show(view({ group: "touches_pipeline" }))
    expect(state().group).toBeNull()
    expect(
      screen.getByText("The table cannot group by touches pipeline.")
    ).toBeVisible()
  })

  it("hides a pipeline on the map, and Undo shows it again", async () => {
    await show(view({ style: { pipeline_id: "p-1", hidden: true } }))
    expect([...state().hiddenPipelines]).toEqual(["p-1"])
    expect(screen.getByText("Hid North line on the map.")).toBeVisible()
    await userEvent.click(screen.getByRole("button", { name: "Undo" }))
    expect(state().hiddenPipelines.size).toBe(0)
  })

  it("loses Undo once the person changes it by hand", async () => {
    await show(view({ group: "state" }))
    expect(screen.getByRole("button", { name: "Undo" })).toBeVisible()
    act(() => state().setGroup("length"))
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull()
  })

  it("says it cannot colour a pipeline yet, and changes nothing", async () => {
    await show(view({ style: { pipeline_id: "p-1", colour: "teal" } }))
    expect(
      screen.getByText(
        "Studio cannot colour or label North line on the map yet."
      )
    ).toBeVisible()
    expect(state().hiddenPipelines.size).toBe(0)
  })
})
