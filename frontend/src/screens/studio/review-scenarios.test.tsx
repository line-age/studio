import { act, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { testNetwork } from "@/test/network"

import { StudioScreen } from "./studio-screen"
import { useCamera, useStudio } from "./studio-store"

/*
 * A reviewer's work, walked from start to end on the whole screen: each test
 * is one thing a person sits down to do. The map is not drawn here; what a
 * click on it does is checked by hand.
 *
 * The test network as of 1937: North line (Alder to Birch with diameter and
 * build date cited; Birch to Cedar with neither, and a diameter proposed),
 * whose owner changed; South line (Dale to Elm, both cited), owner Unknown;
 * and one section in no pipeline, proposed for a pipeline nobody has named.
 */

vi.mock("@/data/load-network", async (original) => ({
  ...(await original<typeof import("@/data/load-network")>()),
  loadNetwork: () => Promise.resolve(testNetwork()),
}))
// The map is not drawn; the bar over it, which offers the Agent, is.
vi.mock("./map/map-area", async () => {
  const { AgentBar } = await import("./map/selection-bar")
  return { MapArea: () => <AgentBar /> }
})

async function open() {
  await act(async () => {
    render(<StudioScreen />)
  })
  return userEvent.setup()
}

const list = () => screen.getByRole("navigation", { name: "Network" })
/** The left list's row for one set: All sections, Unplaced or a pipeline. */
const setRow = (name: RegExp) => within(list()).getByRole("button", { name })
/** North line ticked whole, as a pick of the pipeline does. */
const selectNorthLine = () =>
  act(() => useStudio.getState().selectPipeline("p-1", ["s-1", "s-2"]))
/** The right panel's Details, reading the thing clicked last. */
const details = () => within(screen.getByRole("tabpanel", { name: "Details" }))
const heading = () => details().getByRole("heading", { level: 2 })

beforeEach(() => {
  localStorage.clear()
  window.history.replaceState(null, "", "/")
  useStudio.setState(useStudio.getInitialState(), true)
  useCamera.setState(useCamera.getInitialState(), true)
})

describe("reviewing", () => {
  it("looks one section up and reads its claims", async () => {
    await open()
    act(() => useStudio.getState().select(["s-1"]))
    expect(heading()).toHaveTextContent("Alder to Birch")
    expect(details().getByRole("button", { name: "North line" })).toBeVisible()
    // No owner of its own: its pipeline's owners, as a plain value.
    expect(
      details().getByRole("button", {
        name: "Owner: Yew Fuel Co., Alder Gas Co. from pipeline",
      })
    ).toBeVisible()
    expect(
      details().getByRole("button", { name: "Operator: Unknown" })
    ).toBeVisible()
    expect(
      details().getByRole("button", { name: "Diameter, 1 source" })
    ).toBeVisible()
    // The link now points at this section.
    expect(window.location.search).toContain("sel=s-1")
  })

  it("opens the source behind a value, and puts it away", async () => {
    const user = await open()
    act(() => useStudio.getState().select(["s-1"]))
    // A click on its source word opens where it comes from in place.
    await user.click(details().getByRole("button", { name: /^Diameter, / }))
    const claims = details().getByRole("group", { name: "Claims of Diameter" })
    expect(
      details().getByRole("button", { name: /^Diameter: 12 in/ })
    ).toBeVisible()
    expect(claims).toHaveTextContent("1937 edition")
    // A second click puts it away; the section stays open above.
    await user.click(details().getByRole("button", { name: /^Diameter, / }))
    expect(
      details().queryByRole("group", { name: "Claims of Diameter" })
    ).toBeNull()
    expect(heading()).toHaveTextContent("Alder to Birch")
  })

  it("reads who owned a pipeline, and when, from one of its sections", async () => {
    const user = await open()
    // Clicked in the left list, a pipeline shows its own facts.
    await user.click(setRow(/^North line,/))
    expect(heading()).toHaveTextContent("North line")
    await user.click(details().getByRole("button", { name: /^Owner, / }))
    const owners = within(
      details().getByRole("group", { name: "Claims of Owner" })
    )
    // The period stands apart from the value, never read as part of the name.
    expect(owners.getByText("Alder Gas Co.")).toBeVisible()
    expect(owners.getByText("by 1931")).toBeVisible()
    expect(owners.getByText("Yew Fuel Co.")).toBeVisible()
    expect(owners.getByText("from 1936")).toBeVisible()
    // No source names its operator: Unknown, in words.
    expect(
      details().getByRole("button", { name: "Operator: Unknown" })
    ).toBeVisible()

    // From a section, Owner says the owners are the pipeline's, and its
    // Pipeline row leads back to the pipeline.
    act(() => useStudio.getState().select(["s-1"]))
    await user.click(details().getByRole("button", { name: /^Owner:/ }))
    expect(details().getByText(/^Owner is set on the pipeline\./)).toBeVisible()
    await user.click(details().getByRole("button", { name: "North line" }))
    expect(heading()).toHaveTextContent("North line")
    expect(details().getByRole("button", { name: /^Owner:/ })).toBeVisible()
  })

  it("finds the proposal that waits for a decision", async () => {
    const user = await open()
    act(() => useStudio.getState().select(["s-2"]))
    const diameter = details().getByRole("button", { name: /^Diameter:/ })
    // The proposed value is not shown as if it were cited.
    expect(diameter).toHaveTextContent("Unknown")
    expect(diameter).not.toHaveTextContent("8 in")

    // Opening the fact shows what is proposed and on what evidence.
    await user.click(
      details().getByRole("button", { name: "Diameter, 1 proposed" })
    )
    const claims = details().getByRole("group", { name: "Claims of Diameter" })
    expect(within(claims).getByText("8 in")).toBeVisible()
    expect(within(claims).getByText("Proposed")).toBeVisible()
    expect(claims).toHaveTextContent("1937 edition")
    // It is decided where its evidence is read (plan 2026-12-18-001, R5).
    expect(
      within(claims).getByRole("button", { name: "Accept 8 in for Diameter" })
    ).toBeEnabled()
    expect(
      within(claims).getByRole("button", { name: "Reject 8 in for Diameter" })
    ).toBeEnabled()
  })

  it("works through the sections in no pipeline, one by one", async () => {
    const user = await open()
    // Unplaced: every section in no pipeline, chosen in the left list.
    await user.click(setRow(/^Unplaced/))
    expect(window.location.search).toContain("c=u")
    act(() => useStudio.getState().select(["s-4"]))
    expect(heading()).toHaveTextContent("Unnamed section")
    // In no pipeline, one proposed: the Pipeline row says so; no owner of
    // its own and no pipeline to read one from, so Owner is Unknown.
    const pipeline = details().getByText("Pipeline").parentElement!
    expect(pipeline).toHaveTextContent("P-003")
    expect(pipeline).toHaveTextContent(/proposed/i)
    expect(
      details().getByRole("button", { name: "Owner: Unknown" })
    ).toBeVisible()
  })

  it("looks at only the unplaced sections, and keeps what was selected", async () => {
    const user = await open()
    expect(screen.getByRole("heading", { name: "Network" })).toBeVisible()
    selectNorthLine()
    const selected = [...useStudio.getState().selection]

    await user.click(setRow(/^Unplaced/))
    // The choice follows; the selection does not.
    expect(setRow(/^Unplaced/)).toHaveAttribute("aria-current", "true")
    expect([...useStudio.getState().selection]).toEqual(selected)
    expect(window.location.search).toContain("c=u")
    // Details reads the thing clicked last: Unplaced, as a summary.
    expect(heading()).toHaveTextContent("Unplaced")
    // There is no edition to choose: no edition is in force.
    expect(screen.queryByRole("combobox", { name: /Edition/ })).toBeNull()
  })

  it("hands two pipelines to the Agent and is ready to type", async () => {
    const user = await open()
    // Both pipelines ticked whole.
    act(() => useStudio.getState().select(["s-1", "s-2", "s-3", "s-5", "s-6"]))
    const bar = within(screen.getByRole("group", { name: "Selection" }))
    await user.click(bar.getByRole("button", { name: /^Ask the Agent about / }))

    const agent = screen.getByRole("complementary", { name: "Agent" })
    // Each pipeline is one chip, whole.
    expect(
      within(agent).getByRole("button", {
        name: "Remove North line · whole pipeline",
      })
    ).toBeVisible()
    expect(
      within(agent).getByRole("button", {
        name: "Remove South line · whole pipeline",
      })
    ).toBeVisible()
    expect(
      within(agent).getByRole("textbox", { name: "Message to the Agent" })
    ).toHaveFocus()
  })

  it("finds nothing in the top bar that does nothing when pressed", async () => {
    await open()
    const bar = screen
      .getByRole("heading", { level: 1 })
      .closest("header") as HTMLElement
    expect(
      within(bar)
        .getAllByRole("button")
        .map((b) => b.getAttribute("aria-label") ?? b.textContent)
    ).toEqual(["Agent, waiting for you", "Network: Natural gas", "Help"])
    for (const name of ["Menu", "Undo", "Redo", "Export", "Review changes"]) {
      expect(
        within(bar).queryByRole("button", { name })
      ).not.toBeInTheDocument()
    }
  })
})
