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
vi.mock("./map/map-area", () => ({ MapArea: () => null }))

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
const rowOf = (section: string, attribute: string) =>
  within(claimsOf(section))
    .getAllByRole("treeitem")
    .find((row) => row.textContent?.startsWith(attribute))!
const claimsOf = (section: string) =>
  screen.getByRole("group", { name: `Claims of ${section}` })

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
    const claims = within(claimsOf("Alder to Birch")).getAllByRole("treeitem")
    expect(claims[0]).toHaveTextContent("PipelineNorth line")
    // No owner of its own: its pipeline's owners, as a plain value.
    expect(claims[1]).toHaveTextContent("OwnerYew Fuel Co., Alder Gas Co.")
    expect(claims[2]).toHaveTextContent("OperatorUnknown")
    expect(claims[3]).toHaveTextContent("Diameter12 in")
    expect(claims[3]).toHaveTextContent("Cited by1source")
    // The link now points at this section.
    expect(window.location.search).toContain("sel=s-1")
  })

  it("opens the source behind a value, and puts it away", async () => {
    const user = await open()
    act(() => useStudio.getState().select(["s-1"]))
    await user.click(rowOf("Alder to Birch", "Diameter"))
    // A click on the value opens where it comes from, and Done puts it away.
    expect(screen.getByRole("dialog", { name: "Diameter" })).toBeInTheDocument()
    const detail = screen.getByRole("region", {
      name: "Diameter of Alder to Birch",
    })
    const sources = within(detail).getByRole("list", { name: "Sources" })
    expect(sources).toHaveTextContent("1937 edition")
    await user.click(screen.getByRole("button", { name: "Done" }))
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    // The section stays open above.
    expect(claimsOf("Alder to Birch")).toBeVisible()
  })

  it("reads who owned a pipeline, and when, from one of its sections", async () => {
    const user = await open()
    // Selected whole, a pipeline shows its own claims at the top of the
    // right panel, each with its period (B6).
    selectNorthLine()
    const own = screen.getByRole("group", { name: "Claims about North line" })
    // The period stands apart from the value, never read as part of the name.
    expect(within(own).getByText("Alder Gas Co.")).toBeVisible()
    expect(within(own).getByText("by 1931")).toBeVisible()
    expect(within(own).getByText("Yew Fuel Co.")).toBeVisible()
    expect(within(own).getByText("from 1936")).toBeVisible()
    // No source names it or its operator: both Unknown, in words.
    expect(own).toHaveTextContent("NameUnknown")
    expect(own).toHaveTextContent("OperatorUnknown")

    // From a section, Owner's window says the owners are the pipeline's
    // and leads back to it as a whole, its claims on top again.
    // A lone selected section opens by itself.
    act(() => useStudio.getState().select(["s-1"]))
    await user.click(rowOf("Alder to Birch", "Owner"))
    const facts = screen.getByRole("dialog", { name: "Owner" })
    expect(
      within(facts).getByRole("listitem", { name: "Yew Fuel Co." })
    ).toHaveTextContent("Period")
    const [toPipeline] = within(facts).getAllByRole("button", {
      name: "From the pipeline North line",
    })
    await user.click(toPipeline)
    expect(useStudio.getState().selection).toEqual(new Set(["s-1", "s-2"]))
    expect(
      screen.getByRole("group", { name: "Claims about North line" })
    ).toBeVisible()
    expect(window.location.search).toContain("p=p-1")
  })

  it("finds the proposal that waits for a decision", async () => {
    const user = await open()
    selectNorthLine()
    await user.click(screen.getByRole("treeitem", { name: /Birch to Cedar/ }))
    const diameter = rowOf("Birch to Cedar", "Diameter")
    expect(diameter).toHaveTextContent("Diameter")
    expect(diameter).toHaveTextContent("1 proposal")
    // The proposed value is not shown as if it were cited.
    expect(diameter).toHaveTextContent("Unknown")
    expect(diameter).not.toHaveTextContent("8 in")

    // Opening the claim shows what is proposed and on what evidence.
    await user.click(diameter)
    const detail = screen.getByRole("region", {
      name: "Diameter of Birch to Cedar",
    })
    const proposal = within(
      within(detail).getByRole("list", { name: "Proposed · 1" })
    ).getByRole("listitem", { name: "8 in" })
    expect(proposal).toHaveTextContent("Proposed")
    expect(proposal).toHaveTextContent("1937 edition")
    expect(detail).toHaveTextContent("No accepted claim yet.")
    // Deciding is not built: nothing here pretends to accept or reject.
    expect(
      within(detail).queryByRole("button", { name: /Accept|Reject/ })
    ).toBeNull()
  })

  it("works through the sections in no pipeline, one by one", async () => {
    const user = await open()
    // Unplaced: every section in no pipeline, chosen in the left list.
    await user.click(setRow(/^Unplaced/))
    expect(window.location.search).toContain("c=u")
    act(() => useStudio.getState().select(["s-4"]))
    const section = screen.getByRole("treeitem", { name: /Unnamed section/ })
    expect(section).not.toHaveTextContent("cited")
    // A lone section: it is open to its claims already.
    // In no pipeline, one proposed: the Pipeline row says so; no owner of
    // its own and no pipeline to read one from, so Owner is Unknown.
    const pipeline = rowOf("Unnamed section", "Pipeline")
    expect(pipeline).toHaveTextContent("Not yet P-003's")
    expect(pipeline).toHaveTextContent("1 proposal")
    expect(rowOf("Unnamed section", "Owner")).toHaveTextContent("Unknown")
    await user.click(pipeline)
    const detail = screen.getByRole("region", {
      name: "Pipeline of Unnamed section",
    })
    expect(detail).toHaveTextContent(
      "The stitch tool proposes that this section is part of P-003, whose name is Unknown. Score 0.70."
    )
    // Nothing decides: the one button here only asks the Agent.
    expect(
      within(detail)
        .getAllByRole("button")
        .map((button) => button.textContent)
    ).toEqual(["Ask the Agent about this"])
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
    // The pipeline's sections are still read on the right, though not chosen.
    expect(screen.getByRole("heading", { name: "North line" })).toBeVisible()
    // There is no edition to choose: no edition is in force.
    expect(screen.queryByRole("combobox", { name: /Edition/ })).toBeNull()
  })

  it("hands two pipelines to the Agent and is ready to type", async () => {
    const user = await open()
    // Both pipelines ticked whole.
    act(() => useStudio.getState().select(["s-1", "s-2", "s-3", "s-5", "s-6"]))
    expect(screen.getByRole("heading", { name: "2 pipelines" })).toBeVisible()

    // A right click on a ticked row acts on the whole selection.
    await user.pointer({
      keys: "[MouseRight]",
      target: screen.getByRole("treeitem", { name: /Alder to Birch/ }),
    })
    await user.click(await screen.findByRole("menuitem", { name: "Ask" }))

    const agent = screen.getByRole("complementary", { name: "Agent" })
    expect(within(agent).getByText("North line")).toBeVisible()
    expect(within(agent).getByText("South line")).toBeVisible()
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
