import { readFileSync } from "node:fs"
import { resolve } from "node:path"

import { act, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { parseNetwork } from "@/data/schema"

import { StudioScreen } from "./studio-screen"
import { useCamera, useStudio } from "./studio-store"

/*
 * Every place on the sample's electricity network, through the screen: it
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
// The map is not drawn; the bar over it is.
vi.mock("./map/map-area", async () => {
  const { AgentBar } = await import("./map/selection-bar")
  return { MapArea: () => <AgentBar /> }
})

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
/** A change waiting in the Agent, by its title. */
const waiting = (name: RegExp | string) =>
  within(screen.getByRole("complementary", { name: "Agent" })).getByRole(
    "article",
    { name }
  )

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

  it("reads and edits a line in Details and in a waiting row, in its words", async () => {
    const user = await open()
    // A line clicked in the left list: Details reads it, and its Owner
    // edits in place.
    await user.click(
      list().getByRole("button", { name: "Northgate, 6 sections" })
    )
    expect(details().getByText("Line", { selector: "p" })).toBeVisible()
    await user.click(details().getByRole("button", { name: /^Owner:/ }))
    // It offers the names already used: a box with a list.
    expect(details().getByRole("combobox", { name: "Owner" })).toBeVisible()
    expect(gasWords()).toEqual([])

    // Edit line waits in the Agent as a row, as the Agent's edit offer
    // opens it (no windows).
    act(() =>
      useStudio.getState().edit({ kind: "edit-pipeline", pipelineId: "l-001" })
    )
    const row = within(waiting(/^Edit Northgate/))
    expect(row.getByRole("textbox", { name: "Name" })).toBeVisible()
    expect(gasWords()).toEqual([])
  })

  it("makes a line, and moves sections to one, in those words", async () => {
    const user = await open()
    // Several sections are changed together in Details' selection view: its
    // Line row's picker moves them or makes a line of them.
    act(() => useStudio.getState().select(northgate()))
    await user.click(screen.getByRole("button", { name: "Details" }))
    const picker = async () => {
      await user.click(
        details().getByRole("button", { name: "Change the line of 6 sections" })
      )
      return screen.findByRole("searchbox", { name: "Line of 6 sections" })
    }
    await user.type(await picker(), "Quill")
    expect(
      screen.getByRole("button", { name: "New line “Quill” from these 6" })
    ).toBeVisible()
    expect(gasWords()).toEqual([])
    await user.click(
      screen.getByRole("button", { name: "New line “Quill” from these 6" })
    )
    const dialog = within(
      await screen.findByRole("dialog", { name: "New line" })
    )
    expect(gasWords()).toEqual([])
    await user.click(dialog.getByRole("button", { name: "Create line" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(
      list().getByRole("button", { name: "Quill, 6 sections" })
    ).toBeVisible()

    act(() => useStudio.getState().setClicked({ kind: "selection" }))
    await picker()
    await user.click(screen.getByRole("button", { name: "Ferris tie" }))
    expect(await details().findByText("Ferris tie")).toBeVisible()
    expect(gasWords()).toEqual([])
  })

  it("edits Voltage where natural gas edits Diameter", async () => {
    const user = await open()
    act(() => useStudio.getState().selectSection("e-0001"))
    await user.click(details().getByRole("button", { name: /^Voltage:/ }))
    // A number box, its unit (kV, the only one) written beside it.
    expect(details().getByRole("spinbutton", { name: "Voltage" })).toBeVisible()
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

    // Selected with the Agent open, the line is attached as a whole.
    selectNorthgate()
    expect(await screen.findByTitle(/^Northgate · whole line/)).toBeVisible()
    // The example questions are natural gas's: none is written here.
    expect(gasWords()).toEqual([])
  })

  it("calls a section no source names by its code, its name Unknown", async () => {
    await open()
    // E-0010 has no name.
    act(() => useStudio.getState().openCitation("e-0010", "Voltage"))
    expect(screen.getByRole("tabpanel", { name: "Details" })).toHaveTextContent(
      /E-0010Section · Unknown name/
    )
    expect(gasWords()).toEqual([])
  })
})
