import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { AgentStatement, ViewChange } from "@/data/agent/answer"
import { renderInStudio } from "@/test/in-studio"

import { useStudio } from "../studio-store"
import { AgentCards, type AgentCardsValue } from "./agent-cards"
import { AgentStatementView } from "./agent-statement"

/*
 * The Agent colours the map (KTD9, R18): by a fact, or one set in a colour of
 * its own; made once when its answer arrives, then a live control in the chat
 * (Figma `121:105`) that re-colours with no model, with Undo. On the invented
 * test network North line is p-1 (s-1, s-2).
 */

const view = (fields: Partial<ViewChange>, told = true): AgentStatement => ({
  kind: "view_change",
  text: "Told Studio to colour the map.",
  refs: [],
  view: {
    id: "v-1",
    told,
    section_ids: [],
    rule: "",
    cut_short: false,
    parts: [],
    settings: [],
    ...fields,
  },
})

const colourSet = (
  fields: Partial<NonNullable<ViewChange["colour_set"]>>
): Partial<ViewChange> => ({
  colour_set: {
    section_ids: [],
    selection: false,
    colour: "purple",
    fade_others: false,
    ...fields,
  },
})

async function show(statement: AgentStatement) {
  const value: AgentCardsValue = {
    outcome: () => undefined,
    search: () => undefined,
    report: vi.fn(async () => undefined),
    start: vi.fn(),
    stop: vi.fn(),
    ask: vi.fn(),
    draft: vi.fn(),
    fresh: () => true,
  }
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
const legend = () =>
  screen.getByRole("group", { name: "What the colours mean" })

beforeEach(() => {
  useStudio.setState(useStudio.getInitialState(), true)
})

describe("the Agent colours the map", () => {
  it("colours by owner on arrival as a Colour by widget, and Undo takes it off", async () => {
    const value = await show(view({ colour_by: { fact: "owner" } }))
    expect(state().chatColour).toEqual({ kind: "by", fact: "owner" })
    const widget = screen.getByRole("region", { name: "Colour by" })
    expect(within(widget).getByRole("radio", { name: "Owner" })).toBeChecked()
    expect(within(legend()).getByText("Unknown")).toBeVisible()
    expect(
      within(widget).getByText("Your view only · the map key shows the same")
    ).toBeVisible()
    expect(value.report).toHaveBeenCalledWith(
      "v-1",
      "done",
      "Coloured the map by owner."
    )
    await userEvent.click(within(widget).getByRole("button", { name: "Undo" }))
    expect(state().chatColour).toBeNull()
    expect(screen.queryByRole("region", { name: "Colour by" })).toBeNull()
    expect(screen.getByText(/Undone\.$/)).toBeVisible()
  })

  it("re-colours by another fact from its tab, and Undo still goes back to none", async () => {
    const value = await show(view({ colour_by: { fact: "owner" } }))
    const widget = screen.getByRole("region", { name: "Colour by" })
    await userEvent.click(
      within(widget).getByRole("radio", { name: "First seen" })
    )
    expect(state().chatColour).toEqual({ kind: "by", fact: "first_seen" })
    expect(
      within(widget).getByRole("radio", { name: "First seen" })
    ).toBeChecked()
    expect(value.report).toHaveBeenCalledTimes(1)
    await userEvent.click(within(widget).getByRole("button", { name: "Undo" }))
    expect(state().chatColour).toBeNull()
  })

  it("labels each line with its diameter while its switch is on", async () => {
    await show(view({ colour_by: { fact: "owner" } }))
    const labels = screen.getByRole("switch", {
      name: "Label each line with its diameter",
    })
    await userEvent.click(labels)
    expect(state().chatColour).toEqual({
      kind: "by",
      fact: "owner",
      labels: true,
    })
    expect(labels).toBeChecked()
  })

  it("resets to the plain map, also when an earlier answer had coloured it", async () => {
    useStudio.setState({ chatColour: { kind: "by", fact: "size" } })
    await show(view({ colour_by: { fact: "owner" } }))
    await userEvent.click(screen.getByRole("button", { name: "Reset" }))
    expect(state().chatColour).toBeNull()
  })

  it("colours a named pipeline in the colour asked for, as a Colour a set widget", async () => {
    const value = await show(
      view(colourSet({ named: "North line", colour: "red" }))
    )
    const colour = state().chatColour
    expect(colour).toMatchObject({ kind: "set", colour: "red" })
    expect(colour?.kind === "set" && [...colour.sectionIds]).toEqual([
      "s-1",
      "s-2",
    ])
    const widget = screen.getByRole("region", { name: "Colour a set" })
    expect(within(widget).getByText("2 sections")).toBeVisible()
    expect(within(widget).getByText("North line")).toBeVisible()
    expect(within(widget).getByRole("radio", { name: "Red" })).toBeChecked()
    expect(value.report).toHaveBeenCalledWith(
      "v-1",
      "done",
      "Coloured North line red."
    )
  })

  it("draws a colour the map does not have in purple, and says so", async () => {
    await show(view(colourSet({ named: "North line", asked: "teal" })))
    expect(screen.getByRole("radio", { name: "Purple" })).toBeChecked()
    expect(
      screen.getByText(
        /^Teal is not one of the map's colours, so it is drawn in purple\./
      )
    ).toBeVisible()
  })

  it("picks another colour, fades every other line, and Undo still goes back to none", async () => {
    await show(view(colourSet({ named: "North line" })))
    await userEvent.click(screen.getByRole("radio", { name: "Moss" }))
    expect(state().chatColour).toMatchObject({ colour: "moss" })
    expect(screen.getByRole("radio", { name: "Moss" })).toBeChecked()
    await userEvent.click(
      screen.getByRole("switch", { name: "Fade every other line" })
    )
    expect(state().chatColour).toMatchObject({ fade: true })
    await userEvent.click(
      screen.getByRole("switch", { name: "Fade every other line" })
    )
    expect(state().chatColour).toMatchObject({ fade: false })
    await userEvent.click(screen.getByRole("button", { name: "Undo" }))
    expect(state().chatColour).toBeNull()
  })

  it("selects the set, and keeps its colour and its Undo", async () => {
    await show(view(colourSet({ named: "North line" })))
    await userEvent.click(screen.getByRole("button", { name: "Select 2" }))
    expect([...state().selection]).toEqual(["s-1", "s-2"])
    expect(state().chatColour).toMatchObject({ kind: "set" })
    await userEvent.click(screen.getByRole("button", { name: "Undo" }))
    expect(state().selection.size).toBe(0)
    expect(state().chatColour).toBeNull()
  })

  it("says when it found no pipeline to colour, and colours nothing", async () => {
    await show(view(colourSet({ named: "Nowhere" })))
    expect(
      screen.getByText("I found no pipeline or section by that name.")
    ).toBeVisible()
    expect(state().chatColour).toBeNull()
  })

  it("colours a section named by its code", async () => {
    await show(view(colourSet({ named: "section S-0003", colour: "green" })))
    const colour = state().chatColour
    expect(colour?.kind === "set" && [...colour.sectionIds]).toEqual(["s-3"])
    expect(screen.getByText("Dale to Elm")).toBeVisible()
  })

  it("waits for a press when it was only asked", async () => {
    await show(view({ colour_by: { fact: "size" } }, false))
    expect(state().chatColour).toBeNull()
    await userEvent.click(
      screen.getByRole("button", { name: "Colour the map" })
    )
    expect(state().chatColour).toEqual({ kind: "by", fact: "size" })
    expect(screen.getByRole("radio", { name: "Diameter" })).toBeChecked()
  })

  it("colours by the size fact named by its own key", async () => {
    await show(view({ colour_by: { fact: "diameter" } }))
    expect(state().chatColour).toEqual({ kind: "by", fact: "diameter" })
    expect(screen.getByRole("radio", { name: "Diameter" })).toBeChecked()
  })

  it("folds to its line once a later change takes its place", async () => {
    await show(view({ colour_by: { fact: "owner" } }))
    useStudio.getState().applyChatView({ id: "v-2", select: ["s-1"] })
    expect(await screen.findByText("Coloured the map by owner.")).toBeVisible()
    expect(screen.queryByRole("region", { name: "Colour by" })).toBeNull()
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull()
    expect(
      screen.queryByRole("group", { name: "What the colours mean" })
    ).toBeNull()
  })
})
