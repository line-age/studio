import { act, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { testNetwork } from "@/test/network"

import { StudioScreen } from "./studio-screen"
import { useCamera, useStudio } from "./studio-store"

vi.mock("@/data/load-network", async (original) => ({
  ...(await original<typeof import("@/data/load-network")>()),
  loadNetwork: () => Promise.resolve(testNetwork()),
}))
// The map without Mapbox: only its SelectionBar.
vi.mock("./map/map-area", async () => {
  const { AgentBar } = await import("./map/selection-bar")
  return { MapArea: () => <AgentBar /> }
})

async function renderScreen() {
  await act(async () => {
    render(<StudioScreen />)
  })
}

const bar = () => screen.queryByRole("button", { name: "Ask the Agent" })

beforeEach(() => {
  localStorage.clear()
  window.history.replaceState(null, "", "/")
  useStudio.setState(useStudio.getInitialState(), true)
  useCamera.setState(useCamera.getInitialState(), true)
})

describe("The SelectionBar shows for every selection, whatever made it", () => {
  it("shows for a pipeline a link opened", async () => {
    window.history.replaceState(null, "", "/?p=p-1")
    await renderScreen()
    expect(useStudio.getState().selection.size).toBe(2)
    expect(bar()).toBeVisible()
  })

  it("shows for a section a link opened", async () => {
    window.history.replaceState(null, "", "/?sel=s-2")
    await renderScreen()
    expect(bar()).toBeVisible()
  })

  it("shows for a selection made in the store, as the chat's references make it", async () => {
    await renderScreen()
    expect(bar()).toBeNull()
    act(() => useStudio.getState().selectSection("s-3"))
    expect(bar()).toBeVisible()
  })

  it("stays away once dismissed, until the selection changes", async () => {
    const user = userEvent.setup()
    await renderScreen()
    await user.click(screen.getByRole("treeitem", { name: /North line/ }))
    expect(bar()).toBeVisible()
    act(() => useStudio.getState().dismissAgentBar())
    expect(bar()).toBeNull()
    await user.click(screen.getByRole("treeitem", { name: /South line/ }))
    expect(bar()).toBeVisible()
    // Nothing selected, nothing to offer.
    act(() => useStudio.getState().select([]))
    expect(bar()).toBeNull()
  })
})
