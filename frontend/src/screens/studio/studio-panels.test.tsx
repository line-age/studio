import { act, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { Suspense } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { withClaims, type Network } from "@/data/schema"
import { testNetwork } from "@/test/network"

import { LeftPanelContext } from "./left-panel-context"
import { PipelinesPanel } from "./panels/pipelines-panel"
import { PropertiesPanel } from "./panels/properties-panel"
import { pickStatus, statusCount } from "@/test/status-filter"

import { StudioDataProvider } from "./studio-data"
import { useStudio } from "./studio-store"

async function renderPanels(data: Network = testNetwork()) {
  const network = Promise.resolve(data)
  await act(async () => {
    render(
      <Suspense fallback="Loading">
        <LeftPanelContext
          value={{
            panel: "pipelines",
            open: true,
            openPanel: () => {},
            togglePanel: () => {},
            toggleOpen: () => {},
            shown: true,
            rightShown: true,
            keep: () => {},
          }}
        >
          <StudioDataProvider network={network}>
            <div>
              <PipelinesPanel />
            </div>
            <div data-testid="right">
              <PropertiesPanel />
            </div>
          </StudioDataProvider>
        </LeftPanelContext>
      </Suspense>
    )
  })
}

beforeEach(() => {
  localStorage.clear()
  useStudio.setState(useStudio.getInitialState(), true)
})

describe("Studio panels", () => {
  it("lists the pipelines, each with how far its work has come and no status", async () => {
    await renderPanels()
    // The screen opens on All: the pipelines, the proposed one, then what
    // is in no pipeline, by edition.
    const list = screen.getByRole("tree", { name: "Network" })
    const rows = within(list).getAllByRole("treeitem")
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringContaining("North line"),
      expect.stringContaining("South line"),
      expect.stringContaining("P-003"),
      expect.stringContaining("1937 edition1"),
    ])
    // A pipeline says how far its work has come (plan 008, 4.2), in full in
    // its title; never a status word.
    expect(rows[0]).not.toHaveTextContent(
      /In progress|Done|Sufficient|Not started/
    )
    expect(
      within(rows[0]).getByTitle("1 of 2 sections done")
    ).toHaveTextContent(/^1\/2 done$/)
    expect(screen.getByText("Sections")).toBeVisible()
    // A pipeline only proposed comes last, under its own heading, with its
    // score; no source names it, so its name is Unknown.
    expect(list).toHaveTextContent("Proposed pipelines")
    expect(rows[2]).toHaveTextContent("Unknown name")
    // The bare score beside the "Proposed" badge; in words in its title.
    expect(rows[2]).toHaveTextContent("0.70")
    expect(within(rows[2]).getByTitle("Score 0.70")).toBeVisible()
    expect(rows[2]).toHaveTextContent("Proposed")
    // A section only proposed for a pipeline is still in none.
    expect(list).toHaveTextContent("Not in a pipeline1")
  })

  it("heads the right panel of a pipeline no source names with Unknown name and its code", async () => {
    const user = userEvent.setup()
    await renderPanels()

    await user.click(screen.getByRole("treeitem", { name: /P-003/ }))

    const heading = screen.getByRole("heading", { name: "Unknown name" })
    expect(heading).toBeVisible()
    expect(heading.parentElement).toHaveTextContent("P-003")
  })

  it("shows the sections of the selected pipeline and asks the map to show it", async () => {
    const user = userEvent.setup()
    await renderPanels()
    expect(screen.getByText("Nothing selected")).toBeInTheDocument()

    await user.click(screen.getByRole("treeitem", { name: /North line/ }))

    expect(
      screen.getByRole("treeitem", { name: /North line/ })
    ).toHaveAttribute("aria-selected", "true")
    const tree = screen.getByRole("tree", { name: "Sections of North line" })
    expect(within(tree).getAllByRole("treeitem")).toHaveLength(2)
    expect(useStudio.getState().fit?.bounds).toEqual([0, 10, 2, 11])
  })

  it("opens a section to its claims and marks Unknown in words", async () => {
    const user = userEvent.setup()
    await renderPanels()
    await user.click(screen.getByRole("treeitem", { name: /North line/ }))
    await user.click(screen.getByRole("treeitem", { name: /Birch to Cedar/ }))

    const section = screen.getByRole("treeitem", { name: /Birch to Cedar/ })
    expect(section).toHaveAttribute("aria-expanded", "true")
    expect(section).toHaveAttribute("aria-selected", "true")

    const claims = screen.getByRole("group", {
      name: "Claims of Birch to Cedar",
    })
    const rows = within(claims).getAllByRole("treeitem")
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringContaining("North line"),
      // No owner of its own: the pipeline's, as a plain value.
      expect.stringContaining("OwnerYew Fuel Co., Alder Gas Co."),
      "OperatorUnknown",
      expect.stringContaining("StatusUnknown"),
      expect.stringContaining("1 proposal"),
      expect.stringContaining("Build dateUnknown"),
    ])
    expect(rows[0]).toHaveTextContent(/^Pipeline/)
  })

  it("follows a selection made elsewhere, as the map does", async () => {
    await renderPanels()
    act(() => useStudio.getState().selectSection("s-3"))

    expect(
      within(screen.getByRole("tree", { name: "Network" })).getByRole(
        "treeitem",
        {
          name: /South line/,
        }
      )
    ).toHaveAttribute("aria-selected", "true")
    expect(
      screen.getByRole("treeitem", { name: /Dale to Elm/ })
    ).toHaveAttribute("aria-selected", "true")
  })

  it("brings a section picked elsewhere to the top of the tree, open", async () => {
    const user = userEvent.setup()
    await renderPanels()
    const calls: { id: string | null; block?: string }[] = []
    const spy = vi
      .spyOn(Element.prototype, "scrollIntoView")
      .mockImplementation(function (this: Element, arg) {
        calls.push({
          id: this.getAttribute("data-section"),
          block: typeof arg === "object" ? arg.block : undefined,
        })
      })
    try {
      act(() => useStudio.getState().selectSection("s-3"))
      const section = screen.getByRole("treeitem", { name: /Dale to Elm/ })
      expect(section).toHaveAttribute("aria-expanded", "true")
      expect(calls.at(-1)).toEqual({ id: "s-3", block: "start" })

      // Picked in the tree itself: only into view, no jump.
      calls.length = 0
      await user.click(screen.getByRole("treeitem", { name: /North line/ }))
      await user.click(screen.getByRole("treeitem", { name: /Birch to Cedar/ }))
      expect(calls.filter((c) => c.id !== null).at(-1)?.block).toBe("nearest")

      // Picked again from elsewhere after the tree moved: to the top again.
      calls.length = 0
      act(() => useStudio.getState().selectSection("s-3"))
      act(() => useStudio.getState().selectSection("s-3"))
      expect(calls.filter((c) => c.id === "s-3")).toHaveLength(2)

      // A lasso that catches one section opens it, as a click does.
      act(() => useStudio.getState().select(["s-1"]))
      expect(useStudio.getState().expandedSectionIds.has("s-1")).toBe(true)
      expect(calls.at(-1)).toEqual({ id: "s-1", block: "start" })
    } finally {
      spy.mockRestore()
    }
  })

  it("ticks every section of a selected pipeline, and the header box selects all or none", async () => {
    const user = userEvent.setup()
    await renderPanels()
    act(() => useStudio.getState().select(["s-1", "s-2"]))

    const all = screen.getByRole("checkbox", { name: "Select all sections" })
    const tree = screen.getByRole("tree", { name: /^Sections of/ })
    const boxes = within(tree).getAllByRole("checkbox")
    expect(all).toBeChecked()
    boxes.forEach((box) => expect(box).toBeChecked())

    await user.click(boxes[0])
    expect(boxes[0]).not.toBeChecked()
    if (boxes.length > 1) expect(all).toHaveAttribute("aria-checked", "mixed")

    await user.click(all)
    expect(all).toBeChecked()
    // Nothing ticked is nothing selected, but the pipeline stays open to
    // read, every box empty: reading is not selecting (B4).
    await user.click(all)
    expect(useStudio.getState().selection.size).toBe(0)
    expect(all).not.toBeChecked()
    expect(all).toHaveAttribute("aria-checked", "false")
    expect(
      screen.queryByRole("heading", { name: "Nothing selected" })
    ).toBeNull()
    within(screen.getByRole("tree", { name: /^Sections of/ }))
      .getAllByRole("checkbox")
      .forEach((box) => expect(box).not.toBeChecked())

    // A box ticks one section again, the others stay listed.
    await user.click(
      within(screen.getByRole("tree", { name: /^Sections of/ })).getAllByRole(
        "checkbox"
      )[0]
    )
    expect(useStudio.getState().selection.size).toBe(1)

    // A change made anywhere else ends the reading.
    act(() => useStudio.getState().select([]))
    expect(
      screen.getByRole("heading", { name: "Nothing selected" })
    ).toBeInTheDocument()
  })

  it("selects only one section from its menu, the rest still listed", async () => {
    const user = userEvent.setup()
    await renderPanels()
    act(() => useStudio.getState().select(["s-1", "s-2"]))
    const tree = screen.getByRole("tree", { name: /^Sections of/ })
    const row = tree.querySelector<HTMLElement>('[data-section="s-2"]')!
    await user.pointer({ keys: "[MouseRight]", target: row })
    await user.click(
      await screen.findByRole("menuitem", { name: "Select only this" })
    )
    expect([...useStudio.getState().selection]).toEqual(["s-2"])
    expect(
      screen
        .getByRole("tree", { name: /^Sections of/ })
        .querySelectorAll("[data-section]")
    ).toHaveLength(2)
  })

  it("adds pipelines by their boxes and lists them grouped on the right", async () => {
    const user = userEvent.setup()
    await renderPanels()
    const list = screen.getByRole("tree", { name: "Network" })

    await user.click(
      within(list).getByRole("checkbox", { name: "Select North line" })
    )
    await user.click(
      within(list).getByRole("checkbox", { name: "Select South line" })
    )
    expect([...useStudio.getState().selection].sort()).toEqual([
      "s-1",
      "s-2",
      "s-3",
      "s-5",
    ])
    expect(
      screen.getByRole("heading", { name: "2 pipelines" })
    ).toBeInTheDocument()
    expect(screen.getByText(/^4 of \d+ selected$/)).toBeInTheDocument()

    // Unticking one section leaves its pipeline partly selected.
    const tree = screen.getByRole("tree", { name: /^Sections of/ })
    await user.click(within(tree).getAllByRole("checkbox")[0])
    expect(
      within(list).getByRole("checkbox", { name: "Select North line" })
    ).toHaveAttribute("aria-checked", "mixed")

    // A plain click on a row replaces the selection with that pipeline.
    await user.click(within(list).getByRole("treeitem", { name: /South line/ }))
    expect([...useStudio.getState().selection]).toEqual(["s-3", "s-5"])
  })

  it("selects a run of rows with Shift, and all or none with the header box", async () => {
    const user = userEvent.setup()
    await renderPanels()
    const list = screen.getByRole("tree", { name: "Network" })
    const rows = within(list).getAllByRole("treeitem")

    await user.click(rows[0])
    await user.keyboard("{Shift>}")
    await user.click(rows[2])
    await user.keyboard("{/Shift}")
    expect(useStudio.getState().selection.size).toBe(5)

    const all = screen.getByRole("checkbox", {
      name: "Select everything shown",
    })
    expect(all).toBeChecked()
    await user.click(all)
    expect(useStudio.getState().selection.size).toBe(0)
    await user.click(all)
    expect(useStudio.getState().selection.size).toBe(5)
  })

  it("hands sections to the Agent as one attachment per pipeline", () => {
    act(() =>
      useStudio.getState().askAgent([
        { pipelineId: "p-1", sectionIds: ["s-1"] },
        { pipelineId: "p-2", sectionIds: "all" },
      ])
    )
    expect(useStudio.getState().agentAsked).toBe(1)
    expect(useStudio.getState().agentAttachments).toEqual([
      { pipelineId: "p-1", sectionIds: ["s-1"] },
      { pipelineId: "p-2", sectionIds: "all" },
    ])

    // Attaching more of a pipeline widens its attachment; it is not doubled.
    act(() =>
      useStudio
        .getState()
        .attachToAgent([{ pipelineId: "p-1", sectionIds: ["s-2"] }])
    )
    expect(useStudio.getState().agentAttachments[0]).toEqual({
      pipelineId: "p-1",
      sectionIds: ["s-1", "s-2"],
    })
  })

  it("steps a selection back: some sections, whole pipelines, nothing", () => {
    const whole = ["s-1", "s-2", "s-3"]
    act(() => useStudio.getState().select(["s-1", "s-3"]))
    act(() => useStudio.getState().stepBack(whole))
    expect([...useStudio.getState().selection]).toEqual(whole)
    act(() => useStudio.getState().stepBack(whole))
    expect(useStudio.getState().selection.size).toBe(0)
  })

  it("moves through the list with the arrow keys and selects with Enter", async () => {
    const user = userEvent.setup()
    await renderPanels()
    const rows = screen.getAllByRole("treeitem")
    rows[0].focus()

    await user.keyboard("{ArrowDown}")
    expect(rows[1]).toHaveFocus()
    await user.keyboard("{Enter}")
    expect([...useStudio.getState().selection]).toEqual(["s-3", "s-5"])
  })

  it("searches every pipeline and opens the first hit with Enter", async () => {
    const user = userEvent.setup()
    await renderPanels()
    const input = screen.getByRole("combobox", { name: "Search name or code" })

    await user.type(input, "cedar")
    const results = screen.getByRole("tree", { name: "Search results" })
    // The pipeline that holds the match, then the matching section under it.
    const found = within(results).getAllByRole("treeitem")
    expect(found).toHaveLength(2)
    expect(found[1]).toHaveTextContent("Birch to Cedar")

    await user.keyboard("{Enter}")
    expect(useStudio.getState()).toMatchObject({
      selection: new Set(["s-2"]),
      selectedSectionId: "s-2",
      query: "",
    })
  })

  it("says so when nothing matches, and Esc clears the search", async () => {
    const user = userEvent.setup()
    await renderPanels()
    const input = screen.getByRole("combobox", { name: "Search name or code" })

    await user.type(input, "zzz")
    expect(screen.getByRole("status")).toHaveTextContent("Nothing matches")
    await user.keyboard("{Escape}")
    expect(input).toHaveValue("")
  })

  it("has one switch, and the title, column, rows and count follow it", async () => {
    const user = userEvent.setup()
    await renderPanels()
    const tabs = within(screen.getByRole("group", { name: "Show" }))
    expect(tabs.getAllByRole("button").map((tab) => tab.textContent)).toEqual([
      "All",
      "Pipelines",
      "Unplaced",
    ])
    expect(tabs.getByRole("button", { name: "All" })).toHaveAttribute(
      "aria-pressed",
      "true"
    )
    expect(screen.getByRole("heading", { name: "Network" })).toBeVisible()
    expect(screen.getByText("5 sections")).toBeVisible()
    // No Group by, no edition to choose.
    expect(screen.queryByRole("combobox", { name: "Group by" })).toBeNull()
    expect(screen.queryByRole("combobox", { name: /[Ee]dition/ })).toBeNull()

    await user.click(tabs.getByRole("button", { name: "Pipelines" }))
    expect(useStudio.getState().scope).toBe("pipelines")
    expect(screen.getByRole("heading", { name: "Pipelines" })).toBeVisible()
    // What is counted is said: the pipelines, and the sections its rows
    // hold, the one only proposed for a pipeline among them.
    expect(screen.getByText("2 pipelines · 5 sections")).toBeVisible()
    const pipelines = screen.getByRole("tree", { name: "Pipelines" })
    expect(
      within(pipelines)
        .getAllByRole("treeitem")
        .map((row) => row.textContent)
    ).toEqual([
      expect.stringContaining("North line"),
      expect.stringContaining("South line"),
      expect.stringContaining("P-003"),
    ])
    expect(pipelines).not.toHaveTextContent("Not in a pipeline")

    await user.click(tabs.getByRole("button", { name: "Unplaced" }))
    expect(screen.getByRole("heading", { name: "Unplaced" })).toBeVisible()
    expect(screen.getByText("1 section")).toBeVisible()
    const unplaced = screen.getByRole("tree", { name: "Unplaced" })
    expect(
      within(unplaced)
        .getAllByRole("treeitem")
        .map((row) => row.textContent)
    ).toEqual([expect.stringContaining("1937 edition1")])
    // Editions are not under a heading of their own here.
    expect(unplaced).not.toHaveTextContent("Not in a pipeline")
  })

  it("keeps the selection through the switch, hidden sections among it", async () => {
    const user = userEvent.setup()
    await renderPanels()
    const tabs = within(screen.getByRole("group", { name: "Show" }))
    const list = screen.getByRole("tree", { name: "Network" })
    await user.click(
      within(list).getByRole("checkbox", { name: "Select North line" })
    )
    await user.click(
      within(list).getByRole("checkbox", { name: /1937 edition/ })
    )
    const picked = ["s-1", "s-2", "s-4"]
    expect([...useStudio.getState().selection].sort()).toEqual(picked)
    for (const tab of ["Unplaced", "Pipelines", "All"]) {
      await user.click(tabs.getByRole("button", { name: tab }))
      expect([...useStudio.getState().selection].sort()).toEqual(picked)
      // The right panel still counts every one of them.
      expect(screen.getByText(/^3 of \d+ selected$/)).toBeVisible()
    }
  })

  it("lets the header box speak for the rows shown, never for hidden ones", async () => {
    const user = userEvent.setup()
    await renderPanels()
    const all = () =>
      screen.getByRole("checkbox", { name: "Select everything shown" })
    // North line is selected, then hidden by the switch.
    await user.click(
      screen.getByRole("checkbox", { name: "Select North line" })
    )
    await user.click(screen.getByRole("button", { name: "Unplaced" }))
    // Nothing shown is selected: the box is empty, not half ticked.
    expect(all()).toHaveAttribute("aria-checked", "false")
    // Ticking it adds what is shown and keeps the hidden pipeline.
    await user.click(all())
    expect([...useStudio.getState().selection].sort()).toEqual([
      "s-1",
      "s-2",
      "s-4",
    ])
    expect(all()).toHaveAttribute("aria-checked", "true")
    // Clearing it takes off only what is shown.
    await user.click(all())
    expect([...useStudio.getState().selection].sort()).toEqual(["s-1", "s-2"])
  })

  it("says a widened search stays inside what the switch shows", async () => {
    const user = userEvent.setup()
    act(() => {
      useStudio.getState().setScope("pipelines")
      // Only North line has a section with this diameter.
      useStudio.getState().setDiameters(["12 in"])
    })
    await renderPanels()
    await user.type(
      screen.getByRole("combobox", { name: "Search name or code" }),
      "south"
    )
    const widen = await screen.findByRole("button", {
      name: "Search every pipeline",
    })
    await user.click(widen)
    expect(screen.getByText("Searching every pipeline.")).toBeVisible()
    expect(
      screen.getByRole("group", { name: "Filters in force" })
    ).toHaveTextContent("Every pipeline")
    expect(screen.queryByText(/whole network/i)).toBeNull()
  })

  it("counts, on Pipelines, only the pipelines the filters leave", async () => {
    act(() => {
      useStudio.getState().setScope("pipelines")
      // Only North line has a section with this diameter.
      useStudio.getState().setDiameters(["12 in"])
    })
    await renderPanels()
    const list = screen.getByRole("tree", { name: "Pipelines" })
    expect(within(list).getAllByRole("treeitem")).toHaveLength(1)
    expect(screen.getByText("1 pipeline · 1 section")).toBeVisible()
  })

  it("lists an edition once on the right, whatever the filters leave of it", async () => {
    const user = userEvent.setup()
    const network = testNetwork()
    act(() => useStudio.getState().setScope("unplaced"))
    await renderPanels({
      ...network,
      sections: network.sections.map((s) => ({ ...s, pipelineId: null })),
    })
    // All three sections the 1937 edition first shows are selected; then a
    // filter leaves one of them.
    await user.click(screen.getByRole("treeitem", { name: /1937 edition/ }))
    act(() => useStudio.getState().setDiameters(["6 in"]))
    expect([...useStudio.getState().selection]).toHaveLength(3)
    // One group for the edition, holding all three: never two with one id.
    // It is headed as its row in the list is, and says it is no pipeline.
    const headings = screen.getAllByRole("heading", { name: "1937 edition" })
    expect(headings).toHaveLength(1)
    expect(headings[0].parentElement).toHaveTextContent("Not in a pipeline")
    expect(
      within(screen.getByRole("tree", { name: /^Sections of/ })).getAllByRole(
        "treeitem"
      )
    ).toHaveLength(3)
  })

  it("says the network is empty on Unplaced, not that all is placed", async () => {
    const network = testNetwork()
    act(() => useStudio.getState().setScope("unplaced"))
    await renderPanels({ ...network, pipelines: [], sections: [] })
    const list = screen.getByRole("tree", { name: "Unplaced" })
    expect(list).toHaveTextContent("This network has no sections.")
    expect(list).not.toHaveTextContent("Every section is in a pipeline.")
  })

  it("says so when the length asked for runs backwards", async () => {
    const user = userEvent.setup()
    act(() => useStudio.getState().setLength(50, 5))
    await renderPanels()
    await user.click(screen.getByRole("button", { name: /^Filters/ }))
    expect(
      screen.getByText("From is more than to, so no section can match.")
    ).toBeVisible()
    // Both boxes are marked, and point at what says why.
    for (const name of ["Length from, km", "Length to, km"]) {
      const box = screen.getByRole("spinbutton", { name })
      expect(box).toHaveAttribute("aria-invalid", "true")
      expect(box).toHaveAccessibleDescription(
        "From is more than to, so no section can match."
      )
    }
  })

  it("says why the list is empty: the view, the filters or the search", async () => {
    const user = userEvent.setup()
    await renderPanels()
    const list = () => screen.getByRole("tree")
    // Nothing in the map view while the list follows it (turned on: off by default).
    act(() => {
      useStudio.getState().setOnlyInView(true)
      useStudio.getState().setView([50, 50, 51, 51])
    })
    expect(list()).toHaveTextContent("Nothing in the map view.")
    // Not following: the filters left nothing.
    act(() => {
      useStudio.getState().setOnlyInView(false)
      useStudio.getState().setLength(100000, null)
    })
    expect(list()).toHaveTextContent("Nothing matches the filters.")
    // A search that finds something only outside the filters says so.
    await user.type(
      screen.getByRole("combobox", { name: "Search name or code" }),
      "north"
    )
    expect(screen.getByRole("status")).toHaveTextContent(
      "Nothing inside the filters matches “north”."
    )
  })

  it("lists the sections a search found, each opened by click or keyboard", async () => {
    const user = userEvent.setup()
    await renderPanels()
    await user.type(
      screen.getByRole("combobox", { name: "Search name or code" }),
      "alder"
    )
    const found = screen.getByRole("treeitem", { name: /Alder to Birch/ })
    expect(found).toHaveTextContent("S-0001")
    found.focus()
    await user.keyboard("{Enter}")
    expect([...useStudio.getState().selection]).toEqual(["s-1"])
  })

  it("counts the found sections past the first six", async () => {
    const user = userEvent.setup()
    const network = testNetwork()
    const many = Array.from({ length: 8 }, (_, i) => ({
      ...network.sections[0],
      id: `s-many-${i}`,
      code: `S-01${i}`,
      name: `Many line ${i}`,
    }))
    await renderPanels({ ...network, sections: [...network.sections, ...many] })
    await user.type(
      screen.getByRole("combobox", { name: "Search name or code" }),
      "many line"
    )
    expect(screen.getByText("and 2 more sections")).toBeVisible()
  })

  it("says what a pipeline is when the data has none", async () => {
    const user = userEvent.setup()
    const network = testNetwork()
    await renderPanels({
      ...network,
      pipelines: [],
      sections: network.sections.map((s) => ({
        ...s,
        pipelineId: null,
        proposedMemberships: [],
      })),
    })
    await user.click(screen.getByRole("button", { name: "Pipelines" }))
    const list = screen.getByRole("tree", { name: "Pipelines" })
    expect(within(list).queryAllByRole("treeitem")).toHaveLength(0)
    expect(list).toHaveTextContent("No pipelines yet.")
    expect(list).toHaveTextContent("Make pipeline")
    expect(screen.getByText("0 pipelines · 0 sections")).toBeVisible()
  })

  it("counts and selects, on an edition's row, only what the filters leave", async () => {
    const user = userEvent.setup()
    const network = testNetwork()
    act(() => {
      useStudio.getState().setScope("unplaced")
      useStudio.getState().setDiameters(["6 in"])
    })
    // Every section in no pipeline: the 1937 edition first shows three.
    await renderPanels({
      ...network,
      sections: network.sections.map((s) => ({
        ...s,
        pipelineId: null,
        proposedMemberships: [],
      })),
    })
    const list = screen.getByRole("tree", { name: "Unplaced" })
    // Only s-3 has that diameter: the 1937 row is one section, not three.
    const row = within(list).getByRole("treeitem", { name: /1937 edition/ })
    expect(row).toHaveTextContent("1937 edition1")
    await user.click(row)
    expect([...useStudio.getState().selection]).toEqual(["s-3"])
    // All that shows is selected: the row is ticked, and the right lists one.
    expect(within(row).getByRole("checkbox")).toHaveAttribute(
      "aria-checked",
      "true"
    )
    expect(screen.getByText("1 of 1 selected")).toBeVisible()
    expect(
      screen.queryByRole("treeitem", { name: /Unnamed section/ })
    ).toBeNull()
  })

  it("puts what is in no pipeline last, under its heading, by edition", async () => {
    const user = userEvent.setup()
    await renderPanels()
    const list = screen.getByRole("tree", { name: "Network" })
    expect(list).toHaveTextContent("Not in a pipeline1")
    const row = within(list).getByRole("treeitem", { name: /1937 edition/ })
    await user.click(row)
    expect([...useStudio.getState().selection]).toEqual(["s-4"])
    // A group is not a pipeline: the link does not name one.
    expect(useStudio.getState().selectedPipelineId).toBeNull()
  })

  it("lists a first-seen group's sections on the right, not in the list", async () => {
    const user = userEvent.setup()
    act(() => useStudio.getState().setScope("unplaced"))
    const network = testNetwork()
    // Nothing confirmed part of a pipeline: the 1937 edition first shows three.
    await renderPanels({
      ...network,
      sections: network.sections.map((s) => ({ ...s, pipelineId: null })),
    })
    const list = screen.getByRole("tree", { name: "Unplaced" })
    // The list has one row per group and nothing to open under it.
    expect(
      within(list).queryByRole("button", { name: /^List the sections/ })
    ).toBeNull()
    await user.click(
      within(list).getByRole("treeitem", { name: /1937 edition/ })
    )
    expect(within(list).queryByText("Unnamed section")).toBeNull()
    const row = screen.getByRole("treeitem", { name: /Unnamed section/ })
    await user.click(row)
    // Reading one section keeps the group selected.
    expect([...useStudio.getState().selection]).toEqual(["s-2", "s-3", "s-4"])
    // The one section opens on the right, to its claims.
    expect(useStudio.getState().selectedSectionId).toBe("s-4")
    const claims = screen.getByRole("group", { name: /^Claims of / })
    // In no pipeline, only proposed for one: Owner is Unknown, as everywhere.
    expect(within(claims).getByText("Not yet P-003's")).toBeVisible()
    expect(
      within(claims)
        .getAllByRole("treeitem")
        .find((row) => row.textContent?.startsWith("Owner"))
    ).toHaveTextContent("OwnerUnknown")
    expect(within(claims).getAllByText("Unknown").length).toBeGreaterThan(0)
  })

  it("counts sections beside each filter option, as everywhere else", async () => {
    const user = userEvent.setup()
    await renderPanels()
    await user.click(screen.getByRole("button", { name: "Filters" }))
    // Diameter is Unknown on three sections, one in each row.
    const owner = within(screen.getByRole("group", { name: "Unknown in" }))
      .getByText("Diameter")
      .closest("label")
    expect(owner).toHaveTextContent("Diameter3")
    await user.click(within(owner!).getByRole("checkbox"))
    expect(
      screen.getByRole("button", { name: "Show 3 sections" })
    ).toBeVisible()
  })

  it("takes one filter off by its chip and leaves the others", async () => {
    const user = userEvent.setup()
    await renderPanels()
    act(() => {
      useStudio.getState().toggleUnknownIn("Owner")
      useStudio.getState().setCompanies(["Alder Gas Co."])
    })
    const chips = screen.getByRole("group", { name: "Filters in force" })
    const remove = within(chips).getAllByRole("button", {
      name: /Remove the filter/,
    })
    expect(remove).toHaveLength(2)
    await user.click(remove[0])
    const s = useStudio.getState()
    expect([s.unknownIn.length, s.companies.length].sort()).toEqual([0, 1])
    expect(
      within(chips).getAllByRole("button", { name: /Remove the filter/ })
    ).toHaveLength(1)
    expect(
      screen.getByRole("button", { name: /^Filters, \d+ (is|are) on$/ })
    ).toHaveAttribute("aria-pressed", "true")
  })

  const filterGroups = () =>
    screen
      .getAllByRole("region")
      .map((r) => r.getAttribute("aria-labelledby"))
      .map((id) => document.getElementById(id!)?.textContent)

  it("shows a filter only while it has something to tell apart", async () => {
    const user = userEvent.setup()
    await renderPanels()
    await user.click(screen.getByRole("button", { name: /^Filters/ }))
    // The invented sample is in no US state and has no proposed end: those
    // filters could narrow nothing and are left out. The old Pipeline filter
    // is gone: the switch does that.
    expect(filterGroups()).toEqual([
      "Status",
      "First shown by",
      "Length",
      "Company",
      "Diameter",
      "Build date",
      "Added to Lineage",
      "Unknown in",
    ])
    // Status always shows; its two boxes only while they can narrow.
    const status = screen.getByRole("group", { name: "Sections by status" })
    expect(within(status).getByText("Needs your decision")).toBeVisible()
    expect(within(status).getByText("Changed since review")).toBeVisible()
  })

  it("leaves out a filter every section answers the same way, until it is on", async () => {
    const user = userEvent.setup()
    const network = testNetwork()
    // No section has a cited diameter: Unknown on all of them.
    const bare = {
      ...network,
      sections: network.sections.map((s) =>
        withClaims(
          { ...s, changedSinceReview: false },
          s.claims!.map((c) =>
            c.attribute === "Diameter"
              ? { ...c, value: null, citations: [], proposals: [] }
              : c
          )
        )
      ),
    }
    await renderPanels(bare)
    await user.click(screen.getByRole("button", { name: /^Filters/ }))
    expect(filterGroups()).not.toContain("Diameter")
    const status = screen.getByRole("group", { name: "Sections by status" })
    expect(within(status).queryByText("Changed since review")).toBeNull()
    // A filter that is on always shows, so it can be taken off.
    act(() => useStudio.getState().setDiameters(["6 in"]))
    expect(filterGroups()).toContain("Diameter")
  })

  it("offers the filters about a section on All and Unplaced, not on Pipelines", async () => {
    const user = userEvent.setup()
    act(() => useStudio.getState().setFirstSeenEditions(["ed-1931"]))
    await renderPanels()
    // In force on All: a chip, and the two sections the 1931 map first shows.
    const chips = () =>
      screen.queryByRole("group", { name: "Filters in force" })
    expect(chips()).toHaveTextContent("First shown by the 1931 edition")
    expect(screen.getByText("2 sections")).toBeVisible()

    await user.click(screen.getByRole("button", { name: "Pipelines" }))
    // Paused: no chip, every pipeline listed, the filter button not lit.
    expect(chips()).toBeNull()
    expect(screen.getByText("2 pipelines · 5 sections")).toBeVisible()
    expect(screen.getByRole("button", { name: "Filters" })).toHaveAttribute(
      "aria-pressed",
      "false"
    )
    await user.click(screen.getByRole("button", { name: "Filters" }))
    expect(filterGroups()).not.toContain("First shown by")
    expect(filterGroups()).not.toContain("Length")
    expect(filterGroups()).toContain("Company")
    await user.click(screen.getByRole("button", { name: "Back to the list" }))

    // Kept, and in force again on the way back.
    expect(useStudio.getState().firstSeenEditions).toEqual(["ed-1931"])
    await user.click(screen.getByRole("button", { name: "All" }))
    expect(chips()).toHaveTextContent("First shown by the 1931 edition")
  })

  it("finds an edition by typing, ticks several, each with its count", async () => {
    const user = userEvent.setup()
    await renderPanels()
    await user.click(screen.getByRole("button", { name: /^Filters/ }))
    const box = screen.getByRole("combobox", { name: "Search editions" })
    expect(box).toHaveAttribute("placeholder", "Find an edition…")
    await user.click(box)
    const options = await screen.findAllByRole("option")
    expect(options.map((o) => o.textContent)).toEqual([
      "1931 edition2",
      "1937 edition3",
    ])
    await user.type(box, "1937")
    await user.click(
      await screen.findByRole("option", { name: /1937 edition/ })
    )
    expect(useStudio.getState().firstSeenEditions).toEqual(["ed-1937"])
    expect(
      screen.getByRole("button", { name: "Show 3 sections" })
    ).toBeVisible()
    await user.clear(box)
    await user.type(box, "1931")
    await user.click(
      await screen.findByRole("option", { name: /1931 edition/ })
    )
    expect(useStudio.getState().firstSeenEditions).toEqual([
      "ed-1937",
      "ed-1931",
    ])
    expect(
      screen.getByRole("button", { name: "Show 5 sections" })
    ).toBeVisible()
  })

  it("narrows to a tracer's sections, named on screen and kept by id", async () => {
    const user = userEvent.setup()
    const network = testNetwork()
    const ann = { id: "agent-ann", name: "Ann Example" }
    const bob = { id: "agent-bob", name: "Bob Example" }
    await renderPanels({
      ...network,
      sections: network.sections.map((s, i) => ({
        ...s,
        tracedBy: i < 2 ? ann : bob,
      })),
    })
    await user.click(screen.getByRole("button", { name: /^Filters/ }))
    const box = screen.getByRole("combobox", { name: "Search tracers" })
    expect(box).toHaveAttribute("placeholder", "Find a tracer…")
    await user.type(box, "Ann")
    const option = await screen.findByRole("option", { name: /Ann Example/ })
    expect(option).toHaveTextContent("Ann Example2")
    await user.click(option)
    // The id is what is kept, and what a link would carry.
    expect(useStudio.getState().tracers).toEqual(["agent-ann"])
    expect(
      screen.getByRole("button", { name: "Show 2 sections" })
    ).toBeVisible()
    await user.click(screen.getByRole("button", { name: "Back to the list" }))
    expect(
      screen.getByRole("group", { name: "Filters in force" })
    ).toHaveTextContent("Traced by Ann Example")
    // Paused on Pipelines, like the other filters about a section.
    await user.click(screen.getByRole("button", { name: "Pipelines" }))
    expect(screen.queryByRole("group", { name: "Filters in force" })).toBeNull()
  })

  it("leaves Traced by out when the data names no tracer", async () => {
    const user = userEvent.setup()
    await renderPanels()
    await user.click(screen.getByRole("button", { name: /^Filters/ }))
    expect(filterGroups()).not.toContain("Traced by")
  })

  it("narrows by length and by a proposed end, each with a chip", async () => {
    const user = userEvent.setup()
    const network = testNetwork()
    await renderPanels({
      ...network,
      sections: network.sections.map((s) =>
        s.id === "s-4"
          ? {
              ...s,
              proposedEnds: [
                {
                  id: "pe-cut",
                  kind: "cut" as const,
                  otherSectionId: "gone-9",
                  score: 0.6,
                  citations: [],
                },
              ],
            }
          : s
      ),
    })
    await user.click(screen.getByRole("button", { name: /^Filters/ }))
    const ends = screen.getByRole("group", { name: "Proposed end" })
    expect(
      within(ends).getByText("The whole section").closest("label")
    ).toHaveTextContent("The whole section0")
    const part = within(ends).getByText("Part of it").closest("label")!
    expect(part).toHaveTextContent("Part of it1")
    await user.click(within(part).getByRole("checkbox"))
    expect(useStudio.getState().proposedEnd).toEqual(["cut"])
    expect(screen.getByRole("button", { name: "Show 1 section" })).toBeVisible()
    await user.click(screen.getByRole("button", { name: "Clear Proposed end" }))

    await user.type(
      screen.getByRole("spinbutton", { name: "Length from, km" }),
      "100000"
    )
    expect(useStudio.getState().lengthFrom).toBe(100000)
    expect(
      screen.getByRole("button", { name: "Show 0 sections" })
    ).toBeVisible()
    await user.click(screen.getByRole("button", { name: "Back to the list" }))
    expect(
      screen.getByRole("group", { name: "Filters in force" })
    ).toHaveTextContent("100,000 km or longer")
  })

  it("counts the sections by status, and one click narrows the list", async () => {
    const user = userEvent.setup()
    await renderPanels()
    expect(await statusCount("All")).toBe(5)
    expect(await statusCount("Done")).toBe(2)
    expect(await statusCount("Not started")).toBe(3)
    // A diameter proposed on one section, a pipeline proposed for another.
    expect(await statusCount("Needs your decision")).toBe(2)
    // No status badge in the list while no status is chosen.
    expect(screen.queryByRole("group", { name: "Filters in force" })).toBeNull()

    await pickStatus("Not started")
    expect(
      screen.getByRole("group", { name: "Filters in force" })
    ).toHaveTextContent("Not started")
    const list = screen.getByRole("tree", { name: "Network" })
    // North and South line stay: one of each one's sections is not started.
    expect(
      within(list)
        .getAllByRole("treeitem")
        .map((row) => row.textContent)
    ).toEqual([
      expect.stringContaining("North line"),
      expect.stringContaining("South line"),
      expect.stringContaining("P-003"),
      // s-4, proposed for P-003, is also in no pipeline yet.
      expect.stringContaining("1937 edition1"),
    ])

    // In the right panel the section that does not match is dimmed.
    await user.click(within(list).getByText("North line"))
    const tree = screen.getByRole("tree", { name: /^Sections of/ })
    const dimmed = within(tree)
      .getAllByRole("treeitem")
      .filter((row) => row.hasAttribute("data-dimmed"))
    expect(dimmed.map((row) => row.textContent)).toEqual([
      expect.stringContaining("Alder to Birch"),
    ])

    // Its badge takes the filter off.
    await user.click(
      screen.getByRole("button", { name: "Remove the filter: Not started" })
    )
    expect(useStudio.getState().status).toBe("all")
  })

  it("opens the filters in place of the list and keeps them on the way back", async () => {
    const user = userEvent.setup()
    await renderPanels()
    await user.click(screen.getByRole("button", { name: "Filters" }))
    expect(screen.queryByRole("tree", { name: "Pipelines" })).toBeNull()

    await user.click(screen.getByRole("checkbox", { name: /Diameter/ }))
    // The count is live: three sections have no cited diameter.
    const show = screen.getByRole("button", { name: "Show 3 sections" })
    await user.click(show)

    expect(screen.getByRole("tree", { name: "Network" })).toBeVisible()
    expect(useStudio.getState().unknownIn).toEqual(["Diameter"])
    expect(
      screen.getByRole("button", { name: /^Filters, \d+ (is|are) on$/ })
    ).toHaveAttribute("aria-pressed", "true")

    // The filter shows as a chip under the search, and comes off there.
    const chips = screen.getByRole("group", { name: "Filters in force" })
    expect(chips).toHaveTextContent("Unknown diameter")
    await user.click(
      within(chips).getByRole("button", { name: /Remove the filter/ })
    )
    expect(useStudio.getState().unknownIn).toEqual([])
  })

  it("clears every filter, the status among them", async () => {
    const user = userEvent.setup()
    await renderPanels()
    act(() => {
      useStudio.getState().setStatus("not-started")
      useStudio.getState().toggleUnknownIn("Owner")
    })
    await user.click(
      screen.getByRole("button", { name: /^Filters, \d+ (is|are) on$/ })
    )
    await user.click(screen.getByRole("button", { name: "Clear all" }))
    expect(useStudio.getState().unknownIn).toEqual([])
    expect(useStudio.getState().status).toBe("all")
    await user.click(screen.getByRole("button", { name: "Back to the list" }))
    expect(screen.getByRole("tree", { name: "Network" })).toBeVisible()
  })
})

describe("Reading is not selecting", () => {
  it("opens one section after another and keeps the whole pipeline selected", async () => {
    const user = userEvent.setup()
    await renderPanels()
    await user.click(screen.getByRole("treeitem", { name: /North line/ }))
    expect(useStudio.getState().selection).toEqual(new Set(["s-1", "s-2"]))

    await user.click(screen.getByRole("treeitem", { name: /Alder to Birch/ }))
    await user.click(screen.getByRole("treeitem", { name: /Birch to Cedar/ }))

    expect(useStudio.getState().selection).toEqual(new Set(["s-1", "s-2"]))
    expect(useStudio.getState().selectedSectionId).toBe("s-2")
    expect(
      screen.getByRole("treeitem", { name: /Birch to Cedar/ })
    ).toHaveAttribute("aria-selected", "true")
    expect(screen.getByText("2 of 2 selected")).toBeInTheDocument()
  })

  it("keeps the selection when a claim is opened", async () => {
    const user = userEvent.setup()
    await renderPanels()
    await user.click(screen.getByRole("treeitem", { name: /North line/ }))
    await user.click(screen.getByRole("treeitem", { name: /Birch to Cedar/ }))
    const claims = screen.getByRole("group", {
      name: "Claims of Birch to Cedar",
    })
    await user.click(
      within(claims)
        .getAllByRole("treeitem")
        .find((row) => row.textContent?.startsWith("Diameter"))!
    )

    expect(useStudio.getState().selection).toEqual(new Set(["s-1", "s-2"]))
    expect(useStudio.getState().selectedAttribute).toBe("Diameter")
  })

  it("opens a section that is not ticked without ticking it", async () => {
    const user = userEvent.setup()
    await renderPanels()
    act(() => useStudio.getState().select(["s-1"]))
    await user.click(screen.getByRole("treeitem", { name: /Birch to Cedar/ }))

    expect(useStudio.getState().selection).toEqual(new Set(["s-1"]))
    expect(useStudio.getState().selectedSectionId).toBe("s-2")
    expect(
      screen.getByRole("group", { name: "Claims of Birch to Cedar" })
    ).toBeInTheDocument()
  })

  it("closes the section being read on a second click", async () => {
    const user = userEvent.setup()
    await renderPanels()
    await user.click(screen.getByRole("treeitem", { name: /North line/ }))
    const row = () => screen.getByRole("treeitem", { name: /Birch to Cedar/ })
    await user.click(row())
    expect(row()).toHaveAttribute("aria-expanded", "true")
    await user.click(row())
    expect(row()).toHaveAttribute("aria-expanded", "false")
    expect(useStudio.getState().selection).toEqual(new Set(["s-1", "s-2"]))
  })

  it("changes the selection only through the boxes", async () => {
    const user = userEvent.setup()
    await renderPanels()
    await user.click(screen.getByRole("treeitem", { name: /North line/ }))
    await user.click(
      screen.getByRole("checkbox", { name: "Select Alder to Birch" })
    )
    expect(useStudio.getState().selection).toEqual(new Set(["s-2"]))
  })
})

describe("Progress says what it counts", () => {
  it("opens a pipeline in the list to its own claims, and not the right panel", async () => {
    await renderPanels()
    act(() => useStudio.getState().select(["s-1", "s-2"]))
    const panel = screen.getByRole("tree", {
      name: "Sections of North line",
    }).parentElement!
    expect(panel).not.toHaveTextContent("Claims about the pipeline")
    expect(
      screen.queryByRole("group", { name: "Claims about North line" })
    ).toBeNull()

    act(() => useStudio.getState().togglePipelineOpen("p-1"))
    const list = screen.getByRole("tree", { name: "Network" })
    const own = within(list).getByRole("group", {
      name: "Claims about North line",
    })
    expect(own).toHaveTextContent("Owner")
    expect(own).not.toHaveTextContent("cited")
    // An edition has no claims of its own: nothing opens under it.
    expect(within(list).getAllByRole("group")).toHaveLength(1)
  })

  it("puts no count of cited claims on a section's row", async () => {
    await renderPanels()
    act(() => useStudio.getState().select(["s-1", "s-2"]))
    const row = screen.getByRole("treeitem", { name: /Birch to Cedar/ })
    expect(row).not.toHaveTextContent(/cited|\d Unknown/)
  })

  it("counts once in the right panel: how many of its sections are selected", async () => {
    await renderPanels()
    act(() => useStudio.getState().select(["s-1", "s-2"]))
    expect(screen.getByText("2 of 2 selected")).toBeInTheDocument()
    // The row in the list says how far it has come; the panel does not again.
    expect(within(screen.getByTestId("right")).queryByText(/done/)).toBeNull()
    // No second count in the header, and none under the list.
    expect(screen.queryByText("2 sections")).toBeNull()
    expect(screen.queryByText(/sections? in \d+ pipeline/)).toBeNull()

    act(() => useStudio.getState().select(["s-2"]))
    expect(screen.getByText("1 of 2 selected")).toBeInTheDocument()
    expect(screen.queryByText("1 section selected")).toBeNull()
  })

  it("says selected of all in each group of a selection across pipelines", async () => {
    await renderPanels()
    act(() => useStudio.getState().select(["s-1", "s-3"]))
    expect(screen.getAllByText(/^1 of \d selected$/).length).toBe(2)
  })
})

describe("the Filters panel's head", () => {
  it("names the tab it filters and how many filters are on", async () => {
    localStorage.clear()
    useStudio.setState(useStudio.getInitialState(), true)
    const user = userEvent.setup()
    await renderPanels()
    await user.click(screen.getByRole("button", { name: "Filters" }))
    expect(screen.getByText("Filters · All")).toBeVisible()
    expect(screen.getByText("None on")).toBeVisible()
    act(() => useStudio.getState().setDiameters(["6 in"]))
    expect(screen.getByText("1 on")).toBeVisible()
  })
})

describe("Opening a row under it", () => {
  it("opens a pipeline by its chevron, which says whether it is open", async () => {
    const user = userEvent.setup()
    await renderPanels()
    const list = screen.getByRole("tree", { name: "Network" })
    const chevron = within(list).getByRole("button", {
      name: "Claims about North line",
    })
    expect(chevron).toHaveAttribute("aria-expanded", "false")
    // Kept out of Tab: the row takes the keys, ArrowRight and ArrowLeft.
    expect(chevron).toHaveAttribute("tabindex", "-1")

    await user.click(chevron)
    expect(chevron).toHaveAttribute("aria-expanded", "true")
    expect(
      within(list).getByRole("group", { name: "Claims about North line" })
    ).toBeVisible()
    // Opening is not selecting.
    expect(useStudio.getState().selection.size).toBe(0)

    await user.click(chevron)
    expect(
      within(list).queryByRole("group", { name: "Claims about North line" })
    ).toBeNull()
  })

  it("opens a section in the tree by its chevron, which says whether it is open", async () => {
    const user = userEvent.setup()
    await renderPanels()
    act(() => useStudio.getState().select(["s-1", "s-2"]))
    const tree = screen.getByRole("tree", { name: "Sections of North line" })
    const chevron = within(tree).getByRole("button", {
      name: "Claims of Alder to Birch",
    })
    expect(chevron).toHaveAttribute("aria-expanded", "false")
    await user.click(chevron)
    expect(chevron).toHaveAttribute("aria-expanded", "true")
    expect(
      within(tree).getByRole("group", { name: "Claims of Alder to Birch" })
    ).toBeVisible()
  })
})

describe("the search's count", () => {
  it("says matches in words: one match, several matches, no matches", async () => {
    const user = userEvent.setup()
    await renderPanels()
    const box = screen.getByRole("combobox", { name: "Search name or code" })
    await user.type(box, "north line")
    expect(screen.getByText("1 match")).toBeVisible()
    await user.clear(box)
    await user.type(box, "line")
    expect(screen.getByText(/^\d+ matches$/)).toBeVisible()
    await user.clear(box)
    await user.type(box, "zzz")
    expect(screen.getByText("No matches")).toBeVisible()
  })
})

describe("a status, in words", () => {
  it("reads In operation, never store's word operational", async () => {
    await renderPanels()
    act(() => useStudio.getState().select(["s-1"]))
    const claims = screen.getByRole("group", {
      name: "Claims of Alder to Birch",
    })
    const status = within(claims)
      .getAllByRole("treeitem")
      .find((item) => item.textContent?.startsWith("Status"))!
    expect(status).toHaveTextContent("In operation")
    expect(status).not.toHaveTextContent("operational")
  })
})

describe("the list's order", () => {
  it("says the order it is in and what a press does, in words", async () => {
    const user = userEvent.setup()
    await renderPanels()
    const tree = screen.getByRole("tree", { name: /^Network/ })
    const names = () =>
      within(tree)
        .getAllByRole("treeitem")
        .map((row) => row.getAttribute("aria-label") ?? row.textContent)
    const before = names()
    await user.click(
      screen.getByRole("button", {
        name: "Pipeline or edition, in list order. Reverse the list",
      })
    )
    expect(names()).not.toEqual(before)
    await user.click(
      screen.getByRole("button", {
        name: "Pipeline or edition, reversed. Put the list back in order",
      })
    )
    expect(names()).toEqual(before)
  })
})
