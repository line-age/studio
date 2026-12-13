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
  act(() => useStudio.getState().selectPipeline("l-001", northgate()))
const northgate = () =>
  electricity()
    .sections.filter((s) => s.pipelineId === "l-001")
    .map((s) => s.id)
const details = () => within(screen.getByRole("tabpanel", { name: "Details" }))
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

  it("reads and edits a line in Details, and its windows, in its words", async () => {
    const user = await open()
    // A line clicked in the left list: Details reads it, and its Owner
    // edits in place.
    await user.click(
      list().getByRole("button", { name: "Northgate, 6 sections" })
    )
    expect(details().getByText("Line · 6 sections")).toBeVisible()
    await user.click(details().getByRole("button", { name: /^Owner:/ }))
    await user.click(details().getByRole("button", { name: "Edit" }))
    expect(details().getByRole("textbox", { name: "Owner" })).toBeVisible()
    expect(gasWords()).toEqual([])

    // The Edit line window, as the Agent's edit offer opens it (the windows
    // go in U21).
    act(() =>
      useStudio.getState().edit({ kind: "edit-pipeline", pipelineId: "l-001" })
    )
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
    // The map's menu opens these windows (the windows go in U21).
    act(() =>
      useStudio.getState().edit({ kind: "make", sectionIds: northgate() })
    )
    const make = await screen.findByRole("dialog", { name: "Make line" })
    expect(make).toHaveTextContent("are in other lines and will leave them.")
    expect(make).toHaveTextContent("Will make a line of 6 sections")
    expect(gasWords()).toEqual([])
    await close(user)

    act(() =>
      useStudio.getState().edit({ kind: "move", sectionIds: northgate() })
    )
    const move = await screen.findByRole("dialog")
    expect(move).toHaveTextContent("A section is in one line at a time.")
    expect(
      within(move).getByRole("textbox", { name: "Find a line" })
    ).toBeVisible()
    expect(gasWords()).toEqual([])
  })

  it("edits Voltage where natural gas edits Diameter", async () => {
    const user = await open()
    act(() => useStudio.getState().selectSection("e-0001"))
    await user.click(details().getByRole("button", { name: /^Voltage:/ }))
    await user.click(details().getByRole("button", { name: "Edit" }))
    expect(details().getByRole("textbox", { name: "Voltage" })).toBeVisible()
    expect(gasWords()).toEqual([])
  })

  it("says which line a section is in, in Details", async () => {
    await open()
    act(() => useStudio.getState().selectSection("e-0001"))
    const row = details().getByText("Line").parentElement!
    expect(within(row).getByRole("button", { name: "Northgate" })).toBeVisible()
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
})
