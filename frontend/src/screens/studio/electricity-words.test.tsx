import { readFileSync } from "node:fs"
import { resolve } from "node:path"

import { act, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { parseNetwork } from "@/data/schema"

import { StudioScreen } from "./studio-screen"
import { useCamera, useStudio } from "./studio-store"

/*
 * Every window on the sample's electricity network, through the screen: it
 * speaks of lines and Voltage, and of no pipeline, pipe, diameter or inch,
 * in what is shown or in what a screen reader is told.
 */
const electricity = () =>
  parseNetwork(
    JSON.parse(
      readFileSync(
        resolve(__dirname, "../../../public/fixtures/sample-electric.json"),
        "utf8"
      )
    )
  )

vi.mock("@/data/load-network", async (original) => ({
  ...(await original<typeof import("@/data/load-network")>()),
  loadNetwork: () => Promise.resolve(electricity()),
}))
vi.mock("./map/map-area", () => ({ MapArea: () => null }))

const GAS_WORDS = /pipeline|diameter|\bpipe\b|\binch|\bgas\b/i

/** Everything a person reads or hears on the page that is a gas word. */
function gasWords(): string[] {
  const said = [document.body.textContent ?? ""]
  for (const el of document.querySelectorAll("*")) {
    for (const name of ["aria-label", "placeholder", "title", "alt"]) {
      const value = el.getAttribute(name)
      if (value) said.push(value)
    }
  }
  return said.flatMap((text) => text.match(GAS_WORDS) ?? [])
}

beforeEach(() => {
  localStorage.clear()
  window.history.replaceState(null, "", "/?net=electric")
  useStudio.setState(useStudio.getInitialState(), true)
  useCamera.setState(useCamera.getInitialState(), true)
})

async function open() {
  await act(async () => {
    render(<StudioScreen />)
  })
  return userEvent.setup()
}

const list = () => within(screen.getByRole("navigation", { name: "Network" }))

/** Northgate selected whole, as on the map or in the table. */
const selectNorthgate = () =>
  act(() =>
    useStudio.getState().selectPipeline(
      "l-001",
      electricity()
        .sections.filter((s) => s.pipelineId === "l-001")
        .map((s) => s.id)
    )
  )
const menuOf = async (
  user: ReturnType<typeof userEvent.setup>,
  target: HTMLElement
) => {
  await user.pointer({ keys: "[MouseRight]", target })
  return (await screen.findAllByRole("menuitem")).map((i) => i.textContent)
}
const close = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(
    within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel" })
  )
}

describe("on electricity", () => {
  it("lists lines, in the list", async () => {
    await open()
    expect(list().getByRole("button", { name: /^Lines\s*\d+$/ })).toBeVisible()
    expect(
      list().getByRole("button", { name: "Northgate, 6 sections" })
    ).toBeVisible()
    expect(list().getByRole("button", { name: /^Unplaced/ })).toBeVisible()
    expect(screen.getByRole("complementary", { name: "List" })).toBeVisible()
    expect(gasWords()).toEqual([])
  })

  it("changes a line through Edit line and Sections", async () => {
    const user = await open()
    // Edit line, from a claim of the line's own in the right panel.
    selectNorthgate()
    const own = screen.getByRole("group", { name: "Claims about Northgate" })
    await menuOf(user, within(own).getAllByText("Name")[0].closest("div")!)
    await user.click(screen.getByRole("menuitem", { name: "Edit" }))
    expect(
      await screen.findByRole("dialog", { name: "Edit line" })
    ).toBeVisible()
    expect(gasWords()).toEqual([])
    await close(user)

    // No control opens the Sections window now (the windows go in U21).
    act(() =>
      useStudio.getState().edit({
        kind: "sections",
        pipelineId: "l-001",
        add: [],
        remove: [],
        picking: null,
      })
    )
    expect(await screen.findByRole("dialog")).toHaveTextContent(
      "Sections of Northgate"
    )
    expect(gasWords()).toEqual([])
  })

  it("makes a line, and moves sections to one, in those words", async () => {
    const user = await open()
    selectNorthgate()
    const section = await screen.findByRole("treeitem", {
      name: /Northgate to Ferris/,
    })
    expect(await menuOf(user, section)).toEqual(
      expect.arrayContaining(["Make line", "Add to a line"])
    )
    await user.click(screen.getByRole("menuitem", { name: "Make line" }))
    const make = await screen.findByRole("dialog", { name: "Make line" })
    expect(make).toHaveTextContent("are in other lines and will leave them.")
    expect(make).toHaveTextContent("Will make a line of 6 sections")
    expect(gasWords()).toEqual([])
    await close(user)

    await menuOf(user, section)
    await user.click(screen.getByRole("menuitem", { name: "Add to a line" }))
    const move = await screen.findByRole("dialog")
    expect(move).toHaveTextContent("A section is in one line at a time.")
    expect(
      within(move).getByRole("textbox", { name: "Find a line" })
    ).toBeVisible()
    expect(gasWords()).toEqual([])
  })

  it("edits Voltage where natural gas edits Diameter", async () => {
    const user = await open()
    selectNorthgate()
    const section = await screen.findByRole("treeitem", {
      name: /Northgate to Ferris/,
    })
    await menuOf(user, section)
    await user.click(screen.getByRole("menuitem", { name: /^Edit selected/ }))
    const edit = await screen.findByRole("dialog")
    expect(within(edit).getByText("Voltage")).toBeVisible()
    expect(gasWords()).toEqual([])
  })

  it("says which line a section is in, in the fact window", async () => {
    const user = await open()
    selectNorthgate()
    await user.click(
      await screen.findByRole("treeitem", { name: /Northgate to Ferris/ })
    )
    act(() => useStudio.getState().openCitation("e-0001", "Pipeline"))
    const window = await screen.findByRole("dialog")
    expect(window).toHaveTextContent("Line: Northgate")
    expect(window).toHaveTextContent(
      "A person confirmed that this section is part of the line."
    )
    expect(gasWords()).toEqual([])
  })

  it("explains the screen in Help and in the Agent's panel in the network's words", async () => {
    const user = await open()
    await user.click(screen.getByRole("button", { name: "Help" }))
    await user.click(
      await screen.findByRole("menuitem", { name: "Help topics" })
    )
    const help = await screen.findByRole("dialog")
    await user.click(within(help).getByRole("button", { name: "Words" }))
    expect(help).toHaveTextContent("One named power line as a whole")
    expect(help).toHaveTextContent("Neither Voltage nor Build date is cited.")
    expect(gasWords()).toEqual([])
    await user.click(within(help).getByRole("button", { name: "Close" }))

    selectNorthgate()
    expect(await screen.findByText("Whole line")).toBeVisible()
    // The example questions are natural gas's: none is written here.
    expect(gasWords()).toEqual([])
  })

  it("calls a section no source names an electricity section", async () => {
    await open()
    // E-0010 has no name.
    act(() => useStudio.getState().openCitation("e-0010", "Voltage"))
    expect(screen.getByRole("tabpanel", { name: "Details" })).toHaveTextContent(
      "Unnamed electricity section"
    )
    expect(gasWords()).toEqual([])
  })

  it("says how sure the tool is of a proposed line, beside its name", async () => {
    await open()
    // The sections a tool proposes for one line, selected together.
    const proposed = electricity()
      .sections.filter((s) =>
        s.proposedMemberships?.some((m) => m.pipelineId === "l-031")
      )
      .map((s) => s.id)
    act(() => useStudio.getState().select(proposed))
    expect(await screen.findByText("Scores 0.84 to 0.90")).toBeVisible()
    expect(screen.getByText("2 of 2 selected")).toBeVisible()
  })
})
