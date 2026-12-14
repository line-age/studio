import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { AgentStatement, NextStep } from "@/data/agent/answer"
import { renderInStudio } from "@/test/in-studio"

import { useStudio } from "../studio-store"
import { AgentCards, WaysTaken, type AgentCardsValue } from "./agent-cards"
import { AgentStatementView } from "./agent-statement"

/*
 * What can be done next under a line of an answer (Figma section 34). Search
 * and Add ask the Agent for the card that acts; Show and Set are Studio's own.
 * On the invented test network: s-4 is in no pipeline, s-1 is in North line.
 */

const SEARCH: NextStep = {
  id: "w-1",
  kind: "search",
  label: "Search our sources for the owner",
  section_id: "s-4",
  attribute: "owner",
}
const ADD: NextStep = {
  id: "w-2",
  kind: "add",
  label: "Add to North line",
  section_id: "s-4",
  pipeline_id: "p-1",
}
const SHOW: NextStep = {
  id: "w-3",
  kind: "show",
  label: "Show S-0001",
  section_id: "s-1",
}
const SET: NextStep = {
  id: "w-4",
  kind: "set",
  label: "Set the operator",
  section_id: "s-4",
  attribute: "operator",
}

const line = (way: NextStep[]): AgentStatement => ({
  kind: "unknown",
  text: "Store holds no owner for it.",
  refs: [],
  way,
})

const cards = (more: Partial<AgentCardsValue> = {}): AgentCardsValue => ({
  outcome: () => undefined,
  search: () => undefined,
  report: vi.fn(async () => undefined),
  start: vi.fn(),
  stop: vi.fn(),
  ask: vi.fn(),
  draft: vi.fn(),
  fresh: () => false,
  ...more,
})

async function show(
  statement: AgentStatement,
  { value = cards(), taken = new Set<string>(), open = vi.fn() } = {}
) {
  await renderInStudio(
    <AgentCards value={value}>
      <WaysTaken value={taken}>
        <AgentStatementView
          statement={statement}
          name={() => null}
          open={open}
        />
      </WaysTaken>
    </AgentCards>
  )
  return { user: userEvent.setup(), value, open }
}

beforeEach(() => {
  useStudio.setState(useStudio.getInitialState(), true)
})

describe("a next step", () => {
  it("is a button under the line, in the Agent's words", async () => {
    await show(line([ADD, SHOW]))
    expect(screen.getByText("Store holds no owner for it.")).toBeVisible()
    expect(
      screen.getByRole("button", { name: "Add to North line" })
    ).toBeVisible()
    expect(screen.getByRole("button", { name: "Show S-0001" })).toBeVisible()
  })

  it.each([SEARCH, ADD])(
    "asks the Agent for the card on $kind, with the way's id and the network's key",
    async (way) => {
      const { user, value } = await show(line([way]))
      await user.click(screen.getByRole("button", { name: way.label }))
      expect(value.ask).toHaveBeenCalledWith({
        words: way.label,
        about: [{ kind: "section", id: "s-4" }],
        network: "gas",
        action: { kind: "way", offer: way.id },
      })
    }
  )

  it("opens the section on Show, asking the Agent nothing", async () => {
    const { user, value, open } = await show(line([SHOW]))
    await user.click(screen.getByRole("button", { name: "Show S-0001" }))
    expect(open).toHaveBeenCalledWith({ type: "feature", id: "s-1" })
    expect(value.ask).not.toHaveBeenCalled()
  })

  it("opens Edit on the section on Set, asking the Agent nothing", async () => {
    const { user, value } = await show(line([SET]))
    await user.click(screen.getByRole("button", { name: "Set the operator" }))
    expect(useStudio.getState().editing).toEqual({
      kind: "edit-sections",
      sectionIds: ["s-4"],
    })
    expect(value.ask).not.toHaveBeenCalled()
  })

  it("keeps its line and loses its buttons once one was pressed", async () => {
    await show(line([ADD, SHOW]), { taken: new Set(["w-2"]) })
    expect(screen.getByText("Store holds no owner for it.")).toBeVisible()
    expect(screen.queryByRole("button")).toBeNull()
  })

  it("shows nothing under a line with no next step", async () => {
    await show(line([]))
    expect(screen.queryByRole("button")).toBeNull()
  })
})

describe("a pipeline lead", () => {
  const lead: AgentStatement = {
    kind: "lead",
    rule: "pipeline_candidate",
    text: "May be part of North line. A lead, not a fact.",
    note: "S-0001 is drawn touching it and is in North line. Drawn lines touching do not prove the pipes joined; you decide.",
    refs: [],
    way: [ADD, SHOW],
  }

  it("is a block of its own: the line, why in grey, then the buttons, with no prefix", async () => {
    await show(lead)
    expect(screen.getByText(lead.text)).toBeVisible()
    expect(screen.getByText(lead.note!)).toBeVisible()
    expect(screen.queryByText(/^Lead, not a fact:/)).toBeNull()
    expect(
      screen.getByRole("button", { name: "Add to North line" })
    ).toBeVisible()
  })

  it("keeps its line and drops why and the buttons once one was pressed", async () => {
    await show(lead, { taken: new Set(["w-2"]) })
    expect(screen.getByText(lead.text)).toBeVisible()
    expect(screen.queryByText(lead.note!)).toBeNull()
    expect(screen.queryByRole("button")).toBeNull()
  })

  it("with no second line is told as a lead, its buttons under it", async () => {
    await show({ ...lead, note: null, text: "It may be part of North line." })
    expect(screen.getByText(/It may be part of North line\./)).toBeVisible()
    expect(screen.getByRole("button", { name: "Show S-0001" })).toBeVisible()
  })
})
