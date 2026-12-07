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
vi.mock("@/data/load-network", async (original) => ({
  ...(await original<typeof import("@/data/load-network")>()),
  loadNetwork: () =>
    Promise.resolve(
      parseNetwork(
        JSON.parse(
          readFileSync(
            resolve(__dirname, "../../../public/fixtures/sample-electric.json"),
            "utf8"
          )
        )
      )
    ),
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

const line = () => screen.getByRole("treeitem", { name: /Northgate/ })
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
  it("lists lines, and names the list for them", async () => {
    await open()
    expect(screen.getByRole("button", { name: "Lines" })).toBeVisible()
    expect(screen.getByText("Proposed lines")).toBeVisible()
    expect(screen.getByText("Not in a line")).toBeVisible()
    expect(document.querySelector("aside")).toHaveAttribute(
      "aria-label",
      "lines"
    )
    expect(gasWords()).toEqual([])
  })

  it("changes a line through Edit line and Sections", async () => {
    const user = await open()
    expect(await menuOf(user, line())).toEqual(
      expect.arrayContaining(["Edit line", "Sections"])
    )
    await user.click(screen.getByRole("menuitem", { name: "Edit line" }))
    expect(
      await screen.findByRole("dialog", { name: "Edit line" })
    ).toBeVisible()
    expect(gasWords()).toEqual([])
    await close(user)

    await menuOf(user, line())
    await user.click(screen.getByRole("menuitem", { name: "Sections" }))
    expect(await screen.findByRole("dialog")).toHaveTextContent(
      "Sections of Northgate"
    )
    expect(gasWords()).toEqual([])
  })

  it("makes a line, and moves sections to one, in those words", async () => {
    const user = await open()
    await user.click(line())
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

  it("edits Voltage where natural gas edits Diameter, and filters by it", async () => {
    const user = await open()
    await user.click(line())
    const section = await screen.findByRole("treeitem", {
      name: /Northgate to Ferris/,
    })
    await menuOf(user, section)
    await user.click(screen.getByRole("menuitem", { name: /^Edit selected/ }))
    const edit = await screen.findByRole("dialog")
    expect(within(edit).getByText("Voltage")).toBeVisible()
    expect(gasWords()).toEqual([])
    await close(user)

    await user.click(screen.getByRole("button", { name: /^Filter/ }))
    const voltage = await screen.findByRole("group", { name: "Voltage" })
    expect(within(voltage).getByText("132 kV")).toBeVisible()
    await user.click(within(voltage).getByRole("checkbox", { name: /66 kV/ }))
    expect(useStudio.getState().diameters).toEqual(["66 kV"])
    expect(gasWords()).toEqual([])
  })

  it("says which line a section is in, in the fact window", async () => {
    const user = await open()
    await user.click(line())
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

    await user.click(line())
    await user.click(screen.getByRole("button", { name: /Agent/ }))
    expect(await screen.findByText("Whole line")).toBeVisible()
    // The example questions are natural gas's: none is written here.
    expect(gasWords()).toEqual([])
  })

  it("calls a section no source names an electricity section", async () => {
    await open()
    // E-0010 has no name.
    act(() => useStudio.getState().openCitation("e-0010", "Voltage"))
    expect(await screen.findByRole("dialog")).toHaveTextContent(
      "Unnamed electricity section · E-0010"
    )
    expect(gasWords()).toEqual([])
  })

  it("says how sure the tool is of a proposed line, beside its name", async () => {
    const user = await open()
    await user.click(screen.getByRole("treeitem", { name: /Proposed/ }))
    expect(await screen.findByText("Scores 0.84 to 0.90")).toBeVisible()
    expect(screen.getByText("2 of 2 selected")).toBeVisible()
  })
})
