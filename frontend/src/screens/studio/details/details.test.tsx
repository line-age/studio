import { act, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { Toaster } from "@/components/ui/sonner"
import { parseNetwork } from "@/data/schema"

import sample from "../../../../public/fixtures/sample.json"
import { StudioScreen } from "../studio-screen"
import { useCamera, useStudio } from "../studio-store"

/*
 * The right panel's Details on the invented sample: it reads the thing
 * clicked last (a pipeline, a section, a set, the selection), and a fact
 * opens in place to its claims and citations, one at a time, and edits
 * there. The map is not drawn here.
 */

vi.mock("@/data/load-network", async (original) => ({
  ...(await original<typeof import("@/data/load-network")>()),
  loadNetwork: () => Promise.resolve(parseNetwork(sample)),
}))
vi.mock("../map/map-area", () => ({ MapArea: () => null }))

async function renderScreen() {
  await act(async () => {
    render(
      <>
        <StudioScreen />
        <Toaster />
      </>
    )
  })
}

const details = () => screen.getByRole("tabpanel", { name: "Details" })
const list = () => within(screen.getByRole("navigation", { name: "Network" }))
const heading = () => within(details()).getByRole("heading", { level: 2 })

beforeEach(() => {
  localStorage.clear()
  window.history.replaceState(null, "", "/")
  useStudio.setState(useStudio.getInitialState(), true)
  useCamera.setState(useCamera.getInitialState(), true)
})

describe("what Details reads", () => {
  it("shows a pipeline clicked in the left list: its facts, its sections, the map", async () => {
    const user = userEvent.setup()
    await renderScreen()
    await user.click(list().getByRole("button", { name: /^Calder Valley,/ }))
    expect(heading()).toHaveTextContent("Calder Valley")
    const panel = within(details())
    expect(panel.getByText(/^\d+ sections · [\d.,]+ (mi|km)$/)).toBeVisible()
    expect(
      panel.getByRole("button", { name: /^Owner: Calder Valley Gas Co\./ })
    ).toBeVisible()
    expect(panel.getByRole("region", { name: "Its sections" })).toBeVisible()
    expect(panel.getByRole("region", { name: "On the map" })).toBeVisible()
    expect(useStudio.getState().selection.size).toBe(0)
  })

  it("shows a section picked on the map, its Owner read from its pipeline", async () => {
    await renderScreen()
    act(() => useStudio.getState().selectSection("s-0140"))
    expect(heading()).toHaveTextContent("Marsh Fork to Calder Jct")
    const panel = within(details())
    expect(panel.getByText("S-0140 · Calder Valley")).toBeVisible()
    expect(panel.getByRole("button", { name: "Calder Valley" })).toBeVisible()
    expect(
      panel.getByRole("button", {
        name: "Owner: Calder Valley Gas Co. from pipeline",
      })
    ).toBeVisible()
    expect(panel.getByText("Length").parentElement).toHaveTextContent(
      "worked out"
    )
  })

  it("shows All sections and then Unplaced as a summary while nothing is clicked", async () => {
    const user = userEvent.setup()
    await renderScreen()
    await user.click(list().getByRole("button", { name: /All sections/ }))
    expect(heading()).toHaveTextContent("All sections")
    expect(within(details()).getByText("38 sections")).toBeVisible()
    const summary = (label: string) =>
      within(within(details()).getByRole("region", { name: "Summary" }))
        .getByText(label)
        .closest("div")
    expect(summary("Diameter")).toHaveTextContent(
      /\d+ in, .* and \d more \d+ of 38 Unknown$/
    )
    expect(summary("First seen")).toHaveTextContent("1931 to 1937")
    await user.click(list().getByRole("button", { name: /Unplaced/ }))
    expect(heading()).toHaveTextContent("Unplaced")
    expect(summary("Diameter")).toHaveTextContent(/^DiameterUnknown$/)
  })

  it("shows a selection of several as the selection's summary", async () => {
    const user = userEvent.setup()
    await renderScreen()
    act(() => useStudio.getState().select(["s-0140", "s-0900", "s-0901"]))
    // A selection made without a click leaves the right panel shut.
    await user.click(screen.getByRole("button", { name: "Details" }))
    expect(heading()).toHaveTextContent("3 sections")
    expect(
      within(details()).getAllByText(/Calder Valley, 2 sections in none$/)
    ).toHaveLength(2)
    expect(within(details()).getByText("Selection")).toBeVisible()
  })

  it("says in History too what kind of thing it is about", async () => {
    const user = userEvent.setup()
    await renderScreen()
    act(() => useStudio.getState().selectSection("s-0140"))
    await user.click(screen.getByRole("tab", { name: "History" }))
    const history = within(screen.getByRole("tabpanel", { name: "History" }))
    expect(history.getByText("Section")).toBeVisible()
    expect(history.getByText("S-0140 · Calder Valley")).toBeVisible()
  })

  it("goes back to the chosen row's summary when the selection is cleared", async () => {
    const user = userEvent.setup()
    await renderScreen()
    await user.click(list().getByRole("button", { name: /Unplaced/ }))
    act(() => useStudio.getState().selectSection("s-0140"))
    expect(heading()).toHaveTextContent("Marsh Fork to Calder Jct")
    act(() => useStudio.getState().select([]))
    expect(heading()).toHaveTextContent("Unplaced")
  })

  it("follows a section's Pipeline link without changing the left choice", async () => {
    const user = userEvent.setup()
    await renderScreen()
    act(() => useStudio.getState().selectSection("s-0140"))
    await user.click(
      within(details()).getByRole("button", { name: "Calder Valley" })
    )
    expect(heading()).toHaveTextContent("Calder Valley")
    expect(useStudio.getState().chosen).toEqual({ kind: "all" })
  })
})

describe("the trail", () => {
  const steps = () =>
    within(screen.getByRole("navigation", { name: "Trail" }))
      .getAllByRole("listitem")
      .map((li) => li.textContent)

  it("names what Details reads, not a section selected before", async () => {
    const user = userEvent.setup()
    await renderScreen()
    act(() => useStudio.getState().selectSection("s-0140"))
    expect(steps().slice(1)).toEqual([
      "Calder Valley",
      "Marsh Fork to Calder Jct",
    ])
    await user.click(list().getByRole("button", { name: /^Tolland,/ }))
    expect(heading()).toHaveTextContent("Tolland")
    expect(steps().slice(1)).toEqual(["Tolland"])
    await user.click(list().getByRole("button", { name: /Unplaced/ }))
    expect(steps().slice(1)).toEqual(["Unplaced"])
  })

  it("goes up from a section to its pipeline, then to the whole network", async () => {
    const user = userEvent.setup()
    await renderScreen()
    act(() => useStudio.getState().selectSection("s-0140"))
    const trail = within(screen.getByRole("navigation", { name: "Trail" }))
    await user.click(trail.getByRole("button", { name: "Calder Valley" }))
    expect(heading()).toHaveTextContent("Calder Valley")
    await user.click(trail.getByRole("button", { name: "Natural gas" }))
    expect(heading()).toHaveTextContent("All sections")
    expect(steps()).toHaveLength(1)
  })

  it("puts a section in no pipeline under Unplaced, and says a selection as one", async () => {
    const user = userEvent.setup()
    await renderScreen()
    const loose = parseNetwork(sample).sections.find((s) => !s.pipelineId)
    if (!loose) throw new Error("the sample has no loose section")
    act(() => useStudio.getState().selectSection(loose.id))
    expect(steps().slice(1)).toEqual(["Unplaced", loose.name ?? loose.code])
    await user.click(
      within(screen.getByRole("navigation", { name: "Trail" })).getByRole(
        "button",
        { name: "Unplaced" }
      )
    )
    expect(heading()).toHaveTextContent("Unplaced")
    act(() => useStudio.getState().select(["s-0140", "s-0143"]))
    expect(steps().slice(1)).toEqual(["Calder Valley"])
    act(() => useStudio.getState().select(["s-0140", "s-0146"]))
    expect(steps().slice(1)).toEqual(["2 pipelines"])
    act(() => useStudio.getState().select(["s-0140", "s-0146", "s-0900"]))
    expect(steps().slice(1)).toEqual(["2 pipelines, 1 section in none"])
    act(() => useStudio.getState().select(["s-0900", "s-0901"]))
    expect(steps().slice(1)).toEqual(["Unplaced"])
  })
})

describe("the summary of a set", () => {
  it("says the years its sections are first seen, from the first to the last", async () => {
    const user = userEvent.setup()
    await renderScreen()
    await user.click(list().getByRole("button", { name: /All sections/ }))
    expect(within(details()).getByText(/^1\d{3} to 1\d{3}$/)).toBeVisible()
  })
})

describe("a fact opened in place", () => {
  it("opens to its claim, and shows a citation's words only when clicked", async () => {
    const user = userEvent.setup()
    await renderScreen()
    act(() => useStudio.getState().selectSection("s-0140"))
    const panel = within(details())
    await user.click(panel.getByRole("button", { name: /^Diameter: 12 in/ }))
    const claims = within(
      panel.getByRole("group", { name: "Claims of Diameter" })
    )
    expect(claims.getByRole("button", { name: /12 in/ })).toHaveAttribute(
      "aria-expanded",
      "true"
    )
    expect(claims.getByText("Cited")).toBeVisible()
    expect(claims.getByText("States")).toBeVisible()
    expect(claims.queryByText('"12 IN."')).toBeNull()
    await user.click(
      claims.getByRole("button", { name: /Trunk gas lines map/ })
    )
    expect(claims.getByText('"12 IN."')).toBeVisible()
  })

  it("keeps one fact open at a time", async () => {
    const user = userEvent.setup()
    await renderScreen()
    act(() => useStudio.getState().selectSection("s-0140"))
    const panel = within(details())
    await user.click(panel.getByRole("button", { name: /^Diameter:/ }))
    await user.click(panel.getByRole("button", { name: /^First seen:/ }))
    expect(
      panel.queryByRole("group", { name: "Claims of Diameter" })
    ).toBeNull()
    expect(
      panel.getByRole("group", { name: "Claims of First seen" })
    ).toBeVisible()
  })

  it("reads an Unknown fact as the orange word, and its proposal as Proposed", async () => {
    const user = userEvent.setup()
    await renderScreen()
    act(() => useStudio.getState().selectSection("s-0142"))
    const panel = within(details())
    const row = panel.getByRole("button", { name: /^Diameter: Unknown/ })
    expect(row).toHaveTextContent("Unknown")
    expect(row).toHaveTextContent("1 proposed")
    await user.click(row)
    expect(
      within(
        panel.getByRole("group", { name: "Claims of Diameter" })
      ).getByText("Proposed")
    ).toBeVisible()
  })

  it("opens the fact the Agent points at, on its section", async () => {
    await renderScreen()
    act(() => useStudio.getState().openCitation("s-0140", "Last seen"))
    expect(heading()).toHaveTextContent("Marsh Fork to Calder Jct")
    expect(
      within(details()).getByRole("group", { name: "Claims of Last seen" })
    ).toBeVisible()
  })

  it("stays open when a change the chat made to the view is undone", async () => {
    const user = userEvent.setup()
    await renderScreen()
    act(() => {
      useStudio.getState().selectSection("s-0140")
      useStudio.getState().applyChatView({
        id: "vc-1",
        show: { status: "done" },
      })
    })
    await user.click(
      within(details()).getByRole("button", { name: /^Diameter:/ })
    )
    act(() => useStudio.getState().undoChatView())
    expect(
      within(details()).getByRole("group", { name: "Claims of Diameter" })
    ).toBeVisible()
  })

  it("does not switch Details on a change that is not a click", async () => {
    await renderScreen()
    act(() => useStudio.getState().selectSection("s-0140"))
    act(() => useStudio.getState().toggleSelected(["s-0141"]))
    expect(heading()).toHaveTextContent("Marsh Fork to Calder Jct")
  })
})

describe("editing in Details", () => {
  it("sets an Unknown fact of a section by hand, with a toast and Undo", async () => {
    const user = userEvent.setup()
    await renderScreen()
    act(() => useStudio.getState().selectSection("s-0142"))
    const panel = within(details())
    await user.click(panel.getByRole("button", { name: /^Diameter: Unknown/ }))
    await user.click(panel.getByRole("button", { name: "Edit" }))
    // A number, its unit beside it already the network's usual one.
    expect(
      panel.getByRole("combobox", { name: "Unit of Diameter" })
    ).toHaveTextContent("in")
    await user.type(
      panel.getByRole("spinbutton", { name: "Diameter" }),
      "14{Enter}"
    )
    expect(
      await screen.findByText("Set Diameter on Harlow to Brecken.")
    ).toBeVisible()
    expect(screen.getByRole("button", { name: "Undo" })).toBeVisible()
    expect(
      panel.getByRole("button", { name: /^Diameter: 14 in/ })
    ).toBeVisible()
  })

  it("sends a section's Owner to its pipeline: it is set there", async () => {
    const user = userEvent.setup()
    await renderScreen()
    act(() => useStudio.getState().selectSection("s-0140"))
    const panel = within(details())
    await user.click(panel.getByRole("button", { name: /^Owner:/ }))
    expect(panel.queryByRole("button", { name: "Edit" })).toBeNull()
    expect(panel.getByText("Owner is set on the pipeline.")).toBeVisible()
  })

  it("cancels an edit with Esc and saves nothing", async () => {
    const user = userEvent.setup()
    await renderScreen()
    act(() => useStudio.getState().selectSection("s-0140"))
    const panel = within(details())
    await user.click(panel.getByRole("button", { name: /^Diameter:/ }))
    await user.click(panel.getByRole("button", { name: "Edit" }))
    const field = panel.getByRole("spinbutton", { name: "Diameter" })
    expect(field).toHaveValue(12)
    await user.clear(field)
    await user.type(field, "16{Escape}")
    expect(panel.queryByRole("spinbutton")).toBeNull()
    expect(
      panel.getByRole("button", { name: /^Diameter: 12 in/ })
    ).toBeVisible()
  })

  it("refuses a value the rules do not take, saying why", async () => {
    const user = userEvent.setup()
    await renderScreen()
    act(() => useStudio.getState().selectSection("s-0140"))
    const panel = within(details())
    await user.click(panel.getByRole("button", { name: /^Diameter:/ }))
    await user.click(panel.getByRole("button", { name: "Edit" }))
    const field = panel.getByRole("spinbutton", { name: "Diameter" })
    await user.clear(field)
    await user.type(field, "0{Enter}")
    expect(field).toHaveAttribute("aria-invalid", "true")
    expect(field).toHaveAccessibleDescription("Must be more than 0.")
    expect(field).toHaveFocus()
  })

  it("gives Length no Edit: it is worked out", async () => {
    await renderScreen()
    act(() => useStudio.getState().selectSection("s-0140"))
    const length = within(details()).getByText("Length").parentElement
    expect(length).toHaveTextContent("worked out")
    expect(within(length ?? document.body).queryByRole("button")).toBeNull()
  })

  it("edits a pipeline's Owner in place, and its sections read the new one", async () => {
    const user = userEvent.setup()
    await renderScreen()
    await user.click(list().getByRole("button", { name: /^Calder Valley,/ }))
    const panel = within(details())
    await user.click(panel.getByRole("button", { name: /^Owner:/ }))
    await user.click(panel.getByRole("button", { name: "Edit" }))
    // A name: the names already used are offered.
    const field = panel.getByRole("combobox", { name: "Owner" })
    await user.clear(field)
    await user.type(field, "Calder Fuel Co.{Enter}")
    expect(await screen.findByText(/Set Owner on Calder Valley/)).toBeVisible()
    act(() => useStudio.getState().selectSection("s-0140"))
    expect(
      within(details()).getByRole("button", {
        name: "Owner: Calder Fuel Co. from pipeline",
      })
    ).toBeVisible()
  })
})
