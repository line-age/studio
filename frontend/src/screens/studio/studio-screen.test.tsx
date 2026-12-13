import { act, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { testNetwork } from "@/test/network"

import { statusCount } from "@/test/status-filter"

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

  it("opens the Agent at the far left, every region open", async () => {
    await renderScreen()
    expect(sidePanels()).toEqual([
      { name: "Agent", open: true },
      { name: "List", open: true },
      { name: "Details", open: true },
    ])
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
    await user.click(screen.getByRole("button", { name: "List" }))
    await user.click(screen.getByRole("button", { name: "Details" }))
    expect(sidePanels().map((p) => p.open)).toEqual([true, false, false])
    await user.click(screen.getByRole("button", { name: "List" }))
    expect(sidePanels().map((p) => p.open)).toEqual([true, true, false])
  })

  it("closes the table from its toggle and from its own Close, and the link says t=0", async () => {
    const user = userEvent.setup()
    await renderScreen()
    const toggle = screen.getByRole("button", { name: "Table" })
    expect(screen.getByRole("region", { name: "Table" })).toBeVisible()

    await user.click(toggle)
    expect(screen.queryByRole("region", { name: "Table" })).toBeNull()
    expect(window.location.search).toBe("?t=0")

    await user.click(toggle)
    expect(window.location.search).toBe("")
    await user.click(screen.getByRole("button", { name: "Close the table" }))
    expect(screen.queryByRole("region", { name: "Table" })).toBeNull()
    expect(window.location.search).toBe("?t=0")
  })

  it("shows the left choice and the rows on, on the map bar, while the table is closed", async () => {
    window.history.replaceState(
      null,
      "",
      "/?t=0&c=p-1&r=owner,any-of,Alder%2520Gas%2520Co.,,,&r=length,at-least,,1,,"
    )
    await renderScreen()
    expect(
      screen.getByRole("button", {
        name: "Show all sections, not only North line",
      })
    ).toBeVisible()
    expect(screen.getByRole("button", { name: "Filter · 2" })).toBeVisible()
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
    const search = screen.getByRole("combobox", { name: "Search name or code" })
    expect(search).not.toHaveFocus()
    await user.keyboard("/")
    await act(frame)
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
    expect(screen.getByRole("tree", { name: "Pipelines" })).toBeVisible()
    expect(screen.getByRole("button", { name: "Pipelines" })).toHaveAttribute(
      "aria-pressed",
      "true"
    )
    expect(s.onlyInView).toBe(false)
    expect([...s.selection]).toEqual(["s-2"])
    const inForce = screen.getByRole("group", { name: "Filters in force" })
    expect(inForce).toHaveTextContent("Not started")
    expect(inForce).toHaveTextContent("Unknown diameter")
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
    expect(screen.getByRole("tree", { name: "Network" })).toBeVisible()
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
    expect(screen.getByRole("tree", { name: "Network" })).toBeVisible()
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
    expect(screen.getByRole("tree", { name: "Network" })).toBeVisible()
  })
})

describe("Settings", () => {
  it("is gone: nothing a person sets changes what others see", async () => {
    await renderScreen()
    expect(screen.queryByRole("button", { name: "Settings" })).toBeNull()
    // The status rule is the same for everyone.
    expect(await statusCount("Done")).toBe(2)
  })
})
