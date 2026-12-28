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

const DIFFERING = ["s-0140", "s-0145", "s-0146"]

/** Selects sections whose diameters differ. */
async function selectDiffering() {
  await screen.findByRole("navigation", { name: "Network" })
  act(() => useStudio.getState().select(DIFFERING))
}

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
    expect(panel.getByText(/^[\d.,]+ (mi|km)$/)).toBeVisible()
    expect(
      panel.getByRole("button", { name: /^Owner: Calder Valley Gas Co\./ })
    ).toBeVisible()
    expect(
      panel.getByRole("region", { name: /^All \d+ sections$/ })
    ).toBeVisible()
    expect(panel.getByRole("region", { name: "Style" })).toBeVisible()
    expect(useStudio.getState().selection.size).toBe(0)
  })

  it("shows a section picked on the map, its Owner read from its pipeline", async () => {
    await renderScreen()
    act(() => useStudio.getState().selectSection("s-0140"))
    expect(heading()).toHaveTextContent("Marsh Fork to Calder Jct")
    const panel = within(details())
    expect(panel.getByText("Section · S-0140")).toBeVisible()
    expect(panel.getByRole("button", { name: "Calder Valley" })).toBeVisible()
    expect(
      panel.getByRole("button", {
        name: "Owner: Calder Valley Gas Co.",
      })
    ).toBeVisible()
    expect(panel.queryByRole("region", { name: "Worked out" })).toBeNull()
    expect(panel.queryByText("Length")).toBeNull()
  })

  it("shows All sections and then Unplaced as a summary while nothing is clicked", async () => {
    const user = userEvent.setup()
    await renderScreen()
    await user.click(list().getByRole("button", { name: /All sections/ }))
    expect(heading()).toHaveTextContent("All sections")
    expect(
      within(details()).getByText(
        /^38 sections · 7 pipelines · [\d.,]+ (mi|km)$/
      )
    ).toBeVisible()
    const summary = (label: string) =>
      within(within(details()).getByRole("region", { name: "Attributes" }))
        .getByText(label)
        .closest("div")
    expect(summary("Diameter")).toHaveTextContent(/\d+ in \+\d \d+ Unknown/)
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
      within(details()).getByText(
        /^Selection · In Calder Valley, 2 sections in none · [\d.,]+ (mi|km)$/
      )
    ).toBeVisible()
  })

  it("lists every value a selection has, on a fact that edits and one that does not", async () => {
    const user = userEvent.setup()
    await renderScreen()
    await selectDiffering()
    await user.click(screen.getByRole("button", { name: "Details" }))
    const panel = within(details())
    await user.click(
      panel.getByRole("button", { name: /^Diameter, \d values$/ })
    )
    const values = within(
      panel.getByRole("list", { name: "Values of Diameter" })
    )
    expect(values.getAllByRole("listitem").length).toBeGreaterThan(1)
    expect(panel.queryByRole("spinbutton")).toBeNull()
    await user.click(panel.getByRole("button", { name: /^First seen/ }))
    expect(
      panel.getByRole("list", { name: "Values of First seen" })
    ).toBeVisible()
  })

  it("drops an edit when the selection changes, so it never saves on more", async () => {
    const user = userEvent.setup()
    await renderScreen()
    await selectDiffering()
    await user.click(screen.getByRole("button", { name: "Details" }))
    const panel = within(details())
    await user.click(panel.getByRole("button", { name: /^Diameter:/ }))
    expect(panel.getByRole("spinbutton")).toBeVisible()
    act(() =>
      useStudio.getState().select([...useStudio.getState().selection, "s-0900"])
    )
    expect(panel.queryByRole("spinbutton")).toBeNull()
  })

  it("says in History too what kind of thing it is about", async () => {
    const user = userEvent.setup()
    await renderScreen()
    act(() => useStudio.getState().selectSection("s-0140"))
    await user.click(screen.getByRole("tab", { name: "History" }))
    const history = within(screen.getByRole("tabpanel", { name: "History" }))
    expect(history.getByText("Section · S-0140")).toBeVisible()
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
  it("opens to its claim, with each source's own words in view", async () => {
    const user = userEvent.setup()
    await renderScreen()
    act(() => useStudio.getState().selectSection("s-0140"))
    const panel = within(details())
    await user.click(panel.getByRole("button", { name: /^Diameter, / }))
    const claims = within(
      panel.getByRole("group", { name: "Claims of Diameter" })
    )
    expect(claims.getByText("Cited")).toBeVisible()
    expect(claims.getByText("“12 IN.”")).toBeVisible()
    expect(claims.getByText(/^Trunk gas lines map/)).toBeVisible()
  })

  it("keeps one fact open at a time", async () => {
    const user = userEvent.setup()
    await renderScreen()
    act(() => useStudio.getState().selectSection("s-0140"))
    const panel = within(details())
    await user.click(panel.getByRole("button", { name: /^Diameter,/ }))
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
    await user.click(
      panel.getByRole("button", { name: "Diameter, 1 proposed" })
    )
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
      within(details()).getByRole("button", { name: /^Diameter, / })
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

  it("edits a section's Owner in its row, and says when it is the pipeline's", async () => {
    const user = userEvent.setup()
    await renderScreen()
    act(() => useStudio.getState().selectSection("s-0140"))
    const panel = within(details())
    await user.click(panel.getByRole("button", { name: /^Owner, / }))
    expect(panel.getByText(/^This is the pipeline's owner\./)).toBeVisible()
    await user.click(panel.getByRole("button", { name: /^Owner:/ }))
    expect(panel.getByRole("combobox", { name: "Owner" })).toBeVisible()
    await user.keyboard("{Escape}{Escape}")
    await user.click(panel.getByRole("button", { name: "Open Calder Valley" }))
    expect(heading()).toHaveTextContent("Calder Valley")
  })

  it("names a section, and the name shows in its heading", async () => {
    const user = userEvent.setup()
    await renderScreen()
    act(() => useStudio.getState().selectSection("s-0140"))
    const panel = within(details())
    await user.click(panel.getByRole("button", { name: /^Name:/ }))
    const field = panel.getByRole("combobox", { name: "Name" })
    await user.clear(field)
    await user.type(field, "Alder bend{Enter}")
    expect(await screen.findByText(/^Set Name on /)).toBeVisible()
    expect(heading()).toHaveTextContent("Alder bend")
  })

  it("picks a section's Status and the year it holds from, with Undo", async () => {
    const user = userEvent.setup()
    await renderScreen()
    act(() => useStudio.getState().selectSection("s-0140"))
    const panel = within(details())
    await user.click(panel.getByRole("button", { name: /^Status:/ }))
    await user.click(panel.getByRole("combobox", { name: "Status" }))
    await user.click(
      await screen.findByRole("option", { name: "Decommissioned" })
    )
    await user.type(panel.getByRole("textbox", { name: "Since" }), "1999")
    await user.click(panel.getByRole("button", { name: "Save" }))
    expect(await screen.findByText(/^Set Status on /)).toBeVisible()
    expect(
      panel.getByRole("button", { name: /^Status: Decommissioned/ })
    ).toBeVisible()
    const toast = screen.getByText(/^Set Status on /).closest("li")
    await user.click(
      within(toast ?? document.body).getByRole("button", { name: "Undo" })
    )
    expect(
      await panel.findByRole("button", { name: /^Status: In operation/ })
    ).toBeVisible()
  })

  it("sets Owner on several sections at once", async () => {
    const user = userEvent.setup()
    await renderScreen()
    act(() => useStudio.getState().select(["s-0140", "s-0900"]))
    await user.click(screen.getByRole("button", { name: "Details" }))
    const panel = within(details())
    await user.click(panel.getByRole("button", { name: /^Owner:/ }))
    const field = panel.getByRole("combobox", { name: "Owner" })
    await user.clear(field)
    await user.type(field, "Quill Gas Co.")
    await user.click(panel.getByRole("button", { name: "Save on 2 sections" }))
    expect(await screen.findByText(/^Set Owner on 2 sections\./)).toBeVisible()
  })

  it("opens a fact's claims from its source word, and edits from its value", async () => {
    const user = userEvent.setup()
    await renderScreen()
    act(() => useStudio.getState().selectSection("s-0140"))
    const panel = within(details())
    await user.click(panel.getByRole("button", { name: /^Diameter, / }))
    expect(
      panel.getByRole("group", { name: "Claims of Diameter" })
    ).toBeVisible()
    expect(panel.queryByRole("spinbutton")).toBeNull()
    await user.click(panel.getByRole("button", { name: /^Diameter:/ }))
    expect(panel.getByRole("spinbutton", { name: "Diameter" })).toHaveFocus()
    await user.click(panel.getByRole("button", { name: "Cancel" }))
    expect(panel.queryByRole("spinbutton")).toBeNull()
  })

  it("keeps the keyboard's place when an edit ends, and Esc works on its buttons", async () => {
    const user = userEvent.setup()
    await renderScreen()
    act(() => useStudio.getState().selectSection("s-0140"))
    const panel = within(details())
    const value = () => panel.getByRole("button", { name: /^Diameter:/ })
    await user.click(value())
    await user.keyboard("{Escape}")
    expect(value()).toHaveFocus()
    await user.click(value())
    await user.click(panel.getByRole("button", { name: "Cancel" }))
    expect(value()).toHaveFocus()
    await user.click(value())
    act(() => panel.getByRole("button", { name: "Cancel" }).focus())
    await user.keyboard("{Escape}")
    expect(panel.queryByRole("spinbutton")).toBeNull()
    expect(value()).toHaveFocus()
  })

  it("opens the units at once when the unit is pressed", async () => {
    const user = userEvent.setup()
    await renderScreen()
    act(() => useStudio.getState().selectSection("s-0140"))
    const panel = within(details())
    await user.click(
      panel.getByRole("button", { name: "Unit of Diameter: in" })
    )
    expect(await screen.findByRole("option", { name: "mm" })).toBeVisible()
  })

  it("cancels an edit with Esc and saves nothing", async () => {
    const user = userEvent.setup()
    await renderScreen()
    act(() => useStudio.getState().selectSection("s-0140"))
    const panel = within(details())
    await user.click(panel.getByRole("button", { name: /^Diameter:/ }))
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
    const field = panel.getByRole("spinbutton", { name: "Diameter" })
    await user.clear(field)
    await user.type(field, "0{Enter}")
    expect(field).toHaveAttribute("aria-invalid", "true")
    expect(field).toHaveAccessibleDescription("Must be more than 0.")
    expect(field).toHaveFocus()
  })

  it("edits a pipeline's Owner in place, and its sections read the new one", async () => {
    const user = userEvent.setup()
    await renderScreen()
    await user.click(list().getByRole("button", { name: /^Calder Valley,/ }))
    const panel = within(details())
    await user.click(panel.getByRole("button", { name: /^Owner:/ }))
    // A name: the names already used are offered.
    const field = panel.getByRole("combobox", { name: "Owner" })
    await user.clear(field)
    await user.type(field, "Calder Fuel Co.{Enter}")
    expect(await screen.findByText(/Set Owner on Calder Valley/)).toBeVisible()
    act(() => useStudio.getState().selectSection("s-0140"))
    expect(
      within(details()).getByRole("button", {
        name: "Owner: Calder Fuel Co.",
      })
    ).toBeVisible()
  })
})
