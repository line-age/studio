import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { AgentStatement } from "@/data/agent/answer"
import { renderInStudio } from "@/test/in-studio"

import { useStudio } from "../studio-store"
import { AgentStatementView } from "./agent-statement"

/*
 * The Edit form the Agent filled in, drawn as a line with one button (Figma
 * section 36, board B). Invented test network: S-0001 holds a diameter of
 * 12 in, S-0002 none; North line is owned by Yew Fuel Co. now.
 */

const NOTE =
  "Open it, check it, add the source and save. Nothing is changed until you save."

function offer(
  edit: NonNullable<AgentStatement["edit"]>,
  text = "I filled in the Edit form."
): AgentStatement {
  return { kind: "edit_offer", text, note: NOTE, refs: [], edit }
}

const show = (statement: AgentStatement) =>
  renderInStudio(
    <AgentStatementView
      statement={statement}
      name={() => null}
      open={vi.fn()}
    />
  )

beforeEach(() => useStudio.setState({ editing: null }))

describe("an edit the Agent prepared", () => {
  it("is a line with the window's steps under it, and opens the form filled in", async () => {
    await show(
      offer(
        {
          target: "sections",
          feature_ids: ["s-2"],
          attribute: "diameter",
          value: "20 in",
        },
        "I filled in the Edit form: diameter 20 in for Birch to Cedar."
      )
    )
    expect(
      screen.getByText(
        "I filled in the Edit form: diameter 20 in for Birch to Cedar."
      )
    ).toBeInTheDocument()
    expect(screen.getByText(NOTE)).toBeInTheDocument()
    await userEvent.click(
      screen.getByRole("button", { name: "Open the Edit window" })
    )
    // The form itself is tested in edit-sections-dialog.test.tsx: here, what it is opened with.
    expect(useStudio.getState().editing).toEqual({
      kind: "edit-sections",
      sectionIds: ["s-2"],
      prefill: { Diameter: "20 in" },
    })
  })

  it("can be opened again while the value is not saved", async () => {
    const user = userEvent.setup()
    await show(
      offer({
        target: "sections",
        feature_ids: ["s-2"],
        attribute: "diameter",
        value: "20 in",
      })
    )
    const button = screen.getByRole("button", { name: "Open the Edit window" })
    await user.click(button)
    useStudio.setState({ editing: null })
    expect(
      screen.getByRole("button", { name: "Open the Edit window" })
    ).toBeInTheDocument()
  })

  it("goes past once every section holds the value as its own", async () => {
    await show(
      offer({
        target: "sections",
        feature_ids: ["s-1"],
        attribute: "diameter",
        value: "12 in",
      })
    )
    expect(screen.queryByRole("button")).toBeNull()
    expect(screen.queryByText(NOTE)).toBeNull()
  })

  it("stays open while only some of its sections hold the value", async () => {
    await show(
      offer({
        target: "sections",
        feature_ids: ["s-1", "s-2"],
        attribute: "diameter",
        value: "12 in",
      })
    )
    expect(
      screen.getByRole("button", { name: "Open the Edit window" })
    ).toBeInTheDocument()
  })

  it("opens a pipeline's form, and goes past once the pipeline holds the value", async () => {
    const user = userEvent.setup()
    const { unmount } = await show(
      offer({
        target: "pipeline",
        feature_ids: ["p-1"],
        attribute: "operator",
        value: "Alder Gas Co.",
      })
    )
    await user.click(
      screen.getByRole("button", { name: "Open the Edit window" })
    )
    expect(useStudio.getState().editing).toEqual({
      kind: "edit-pipeline",
      pipelineId: "p-1",
      prefill: { Operator: "Alder Gas Co." },
    })
    unmount()
    await show(
      offer({
        target: "pipeline",
        feature_ids: ["p-1"],
        attribute: "owner",
        value: "yew fuel co.",
      })
    )
    expect(screen.queryByRole("button")).toBeNull()
  })

  it("stays open when the value offered is the pipeline's earlier owner, not today's", async () => {
    await show(
      offer({
        target: "pipeline",
        feature_ids: ["p-1"],
        attribute: "owner",
        value: "Alder Gas Co.",
      })
    )
    expect(
      screen.getByRole("button", { name: "Open the Edit window" })
    ).toBeInTheDocument()
  })
})
