import { act, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { testNetwork } from "@/test/network"

import { StudioScreen } from "./studio-screen"
import { useCamera, useStudio } from "./studio-store"

/*
 * A click on a line while the right panel is closed opens the map's card
 * and leaves the right panel closed (`map/section-card.test.tsx` has the
 * card). The map draws no WebGL in jsdom, so it is a button here that does
 * what the map's click does: it asks the regions to stay quiet, then
 * selects the section and makes it the one clicked.
 */

vi.mock("@/data/load-network", async (original) => ({
  ...(await original<typeof import("@/data/load-network")>()),
  loadNetwork: () => Promise.resolve(testNetwork()),
}))
vi.mock("./map/map-area", async () => {
  const { useRegions } = await import("./left-panel-context")
  const { useStudio: store } = await import("./studio-store")
  return {
    MapArea: () => {
      const regions = useRegions()
      return (
        <button
          onClick={() => {
            if (!regions.shown.right) regions.quiet()
            store.getState().selectSection("s-1")
            store.getState().setClicked({ kind: "section", id: "s-1" })
          }}
        >
          Click a line
        </button>
      )
    },
  }
})

const details = () => document.querySelector('aside[aria-label="Details"]')

beforeEach(() => {
  localStorage.clear()
  window.history.replaceState(null, "", "/")
  useStudio.setState(useStudio.getInitialState(), true)
  useCamera.setState(useCamera.getInitialState(), true)
})

describe("a click on a line with the right panel closed", () => {
  it("leaves the right panel closed; the next click elsewhere opens it", async () => {
    const user = userEvent.setup()
    await act(async () => {
      render(<StudioScreen />)
    })
    await user.click(screen.getByRole("button", { name: "Click a line" }))
    expect(useStudio.getState().selection).toEqual(new Set(["s-1"]))
    expect(details()).toHaveAttribute("aria-hidden", "true")

    // Quiet holds for that one click only: a row in the list still opens it.
    await user.click(
      screen.getByRole("button", { name: "North line, 2 sections" })
    )
    expect(details()).not.toHaveAttribute("aria-hidden", "true")
  })
})
