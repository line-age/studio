import { act, render, screen, within, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { testNetwork } from "@/test/network"

import { StudioScreen } from "./studio-screen"
import { useCamera, useStudio } from "./studio-store"

vi.mock("@/data/load-network", async (original) => ({
  ...(await original<typeof import("@/data/load-network")>()),
  loadNetwork: () => Promise.resolve(testNetwork()),
}))
vi.mock("./map/map-area", () => ({ MapArea: () => null }))

async function renderScreen() {
  await act(async () => {
    render(<StudioScreen />)
  })
}

// A hidden panel stays in the page, out of the accessibility tree.
const sidePanels = () =>
  [...document.querySelectorAll("aside")].map((panel) => ({
    name: panel.getAttribute("aria-label"),
    open: panel.getAttribute("aria-hidden") !== "true",
  }))

beforeEach(() => {
  localStorage.clear()
  window.history.replaceState(null, "", "/")
  useStudio.setState(useStudio.getInitialState(), true)
  useCamera.setState(useCamera.getInitialState(), true)
})

describe("the regions", () => {
  afterEach(() => {
    for (const name of [
      "--layout-agent",
      "--layout-panel-left",
      "--layout-panel-right",
    ])
      document.documentElement.style.removeProperty(name)
    window.innerWidth = 1024
  })

  it("opens with the Agent and the list; the right panel and the table closed", async () => {
    await renderScreen()
    expect(sidePanels()).toEqual([
      { name: "Agent", open: true },
      { name: "List", open: true },
      { name: "Details", open: false },
    ])
    expect(screen.queryByRole("region", { name: "Table" })).toBeNull()
    expect(window.location.search).toBe("")
  })

  it("opens the right panel when something is clicked", async () => {
    const user = userEvent.setup()
    await renderScreen()
    await user.click(
      screen.getByRole("button", { name: "North line, 2 sections" })
    )
    expect(sidePanels()[2]).toEqual({ name: "Details", open: true })
  })

  it("leaves the right panel shut when the selection changes without a click", async () => {
    await renderScreen()
    act(() => useStudio.getState().select(["s-1", "s-2"]))
    expect(sidePanels()[2]).toEqual({ name: "Details", open: false })
  })

  it("closes and opens the Agent with its button; opened, the cursor is in it", async () => {
    const user = userEvent.setup()
    await renderScreen()
    const agent = screen.getByRole("button", { name: /^Agent/ })
    await user.click(agent)
    expect(agent).toHaveAttribute("aria-pressed", "false")
    expect(sidePanels()[0]).toEqual({ name: "Agent", open: false })

    await user.click(agent)
    expect(agent).toHaveAttribute("aria-pressed", "true")
    expect(sidePanels()[0]).toEqual({ name: "Agent", open: true })
    await waitFor(() =>
      expect(screen.getByLabelText("Message to the Agent")).toHaveFocus()
    )
  })

  it("closes and opens the list and the right panel from the bar above the map", async () => {
    const user = userEvent.setup()
    await renderScreen()
    await user.click(screen.getByRole("button", { name: "Details" }))
    expect(sidePanels().map((p) => p.open)).toEqual([true, true, true])
    await user.click(screen.getByRole("button", { name: "List" }))
    await user.click(screen.getByRole("button", { name: "Details" }))
    expect(sidePanels().map((p) => p.open)).toEqual([true, false, false])
    await user.click(screen.getByRole("button", { name: "List" }))
    expect(sidePanels().map((p) => p.open)).toEqual([true, true, false])
  })

  it("opens the table from its toggle, the link says t=1, and its own Close shuts it", async () => {
    const user = userEvent.setup()
    await renderScreen()
    const toggle = screen.getByRole("button", { name: "Table" })
    await user.click(toggle)
    expect(screen.getByRole("region", { name: "Table" })).toBeVisible()
    expect(window.location.search).toBe("?t=1")

    await user.click(toggle)
    expect(screen.queryByRole("region", { name: "Table" })).toBeNull()
    expect(window.location.search).toBe("")

    await user.click(toggle)
    await user.click(screen.getByRole("button", { name: "Close the table" }))
    expect(screen.queryByRole("region", { name: "Table" })).toBeNull()
    expect(window.location.search).toBe("")
  })

  it("shows the left choice and the rows on, on the map bar, while the table is closed", async () => {
    window.history.replaceState(
      null,
      "",
      "/?c=p-1&r=owner,any-of,Alder%2520Gas%2520Co.,,,&r=length,at-least,,1,,"
    )
    await renderScreen()
    expect(
      screen.getByRole("button", {
        name: "Show all sections, not only North line",
      })
    ).toBeVisible()
    // R9: every applied row counts, the left choice's included.
    expect(screen.getByRole("button", { name: "Filter · 3" })).toBeVisible()
  })

  it("opens the table with its filter from the map bar's Filter, and the chips stay in the bar", async () => {
    window.history.replaceState(
      null,
      "",
      "/?c=p-1&r=owner,any-of,Alder%2520Gas%2520Co.,,,"
    )
    const user = userEvent.setup()
    await renderScreen()
    const bar = within(screen.getByRole("group", { name: "Map bar" }))
    await user.click(bar.getByRole("button", { name: "Filter · 2" }))
    expect(screen.getByRole("region", { name: "Table" })).toBeVisible()
    expect(await screen.findByRole("dialog", { name: "Filter" })).toBeVisible()
    expect(bar.getByRole("button", { name: "Filter · 2" })).toBeVisible()
    expect(
      bar.getByRole("button", {
        name: "Show all sections, not only North line",
      })
    ).toBeVisible()
    // Nothing was taken off by opening it.
    expect(useStudio.getState().chosen).toEqual({ kind: "pipeline", id: "p-1" })
    expect(useStudio.getState().rows).toHaveLength(1)
  })

  it("shows one side region on a narrow window, and a new selection brings Details in front", async () => {
    document.documentElement.style.setProperty("--layout-agent", "360px")
    document.documentElement.style.setProperty("--layout-panel-left", "264px")
    document.documentElement.style.setProperty("--layout-panel-right", "320px")
    window.innerWidth = 864
    const user = userEvent.setup()
    await renderScreen()
    expect(sidePanels().filter((p) => p.open)).toEqual([
      { name: "List", open: true },
    ])

    act(() => useStudio.getState().select(["s-1"]))
    expect(sidePanels().filter((p) => p.open)).toEqual([
      { name: "Details", open: true },
    ])

    // The list's toggle brings it back in front.
    await user.click(screen.getByRole("button", { name: "List" }))
    expect(sidePanels().filter((p) => p.open)).toEqual([
      { name: "List", open: true },
    ])
  })
})

describe("the search shortcut", () => {
  const frame = () => new Promise((done) => requestAnimationFrame(done))

  it("puts the cursor in the search with /, unless one is typing", async () => {
    const user = userEvent.setup()
    await renderScreen()
    expect(screen.queryByRole("searchbox")).toBeNull()
    await user.keyboard("/")
    await act(frame)
    const search = screen.getByRole("searchbox", { name: "Search pipelines" })
    expect(search).toHaveFocus()
    // In a text field the key is only a character.
    await user.keyboard("a/b")
    expect(search).toHaveValue("a/b")
  })
})

describe("a shared link", () => {
  it("opens on the same switch, status, filters and section", async () => {
    window.history.replaceState(
      null,
      "",
      "/?s=not-started&u=Diameter&fe=ed-1937&v=0&sc=pipelines&sel=s-2"
    )
    await renderScreen()
    const s = useStudio.getState()
    expect(screen.getByRole("navigation", { name: "Network" })).toBeVisible()
    expect(s.onlyInView).toBe(false)
    expect([...s.selection]).toEqual(["s-2"])
    expect(s.status).toBe("not-started")
    expect(s.unknownIn).toEqual(["Diameter"])
    // The address stays as it was: nothing was lost on the way in, the
    // edition filter that waits on Pipelines among it.
    expect(s.firstSeenEditions).toEqual(["ed-1937"])
    // `v=0` is how Studio opens, and is left out once the address is written.
    expect(window.location.search).toBe(
      "?s=not-started&u=Diameter&fe=ed-1937&sc=pipelines&sel=s-2"
    )
  })

  it("opens an older link on All, without the grouping or edition it named", async () => {
    window.history.replaceState(null, "", "/?l=sections&e=ed-1931&pm=in")
    await renderScreen()
    expect(useStudio.getState().scope).toBe("all")
    expect(screen.getByRole("navigation", { name: "Network" })).toBeVisible()
    expect(screen.queryByRole("group", { name: "Filters in force" })).toBeNull()
    // The next change writes the address without them.
    act(() => useStudio.getState().setOnlyInView(true))
    expect(window.location.search).toBe("?v=1")
  })

  it("shows a linked section the link's own switch would hide", async () => {
    // s-2 is in a pipeline; the link is on Unplaced and names it.
    window.history.replaceState(null, "", "/?sc=unplaced&sel=s-2")
    await renderScreen()
    expect([...useStudio.getState().selection]).toEqual(["s-2"])
    expect(useStudio.getState().scope).toBe("all")
    expect(screen.getByRole("navigation", { name: "Network" })).toBeVisible()
  })

  it("ignores what the data does not have, and a broken link", async () => {
    window.history.replaceState(
      null,
      "",
      "/?fe=ed-1800&s=finished&co=Nobody+Ltd&u=Colour&sel=s-999&m=x"
    )
    await renderScreen()
    const s = useStudio.getState()
    expect(s.status).toBe("all")
    expect(s.companies).toEqual([])
    expect(s.unknownIn).toEqual([])
    expect(s.firstSeenEditions).toEqual([])
    expect(s.selection.size).toBe(0)
    expect(screen.queryByRole("group", { name: "Filters in force" })).toBeNull()
    expect(screen.getByRole("navigation", { name: "Network" })).toBeVisible()
  })
})

describe("Settings", () => {
  it("is gone: nothing a person sets changes what others see", async () => {
    await renderScreen()
    expect(screen.queryByRole("button", { name: "Settings" })).toBeNull()
  })
})
