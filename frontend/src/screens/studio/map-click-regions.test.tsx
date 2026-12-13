import { act, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { testNetwork } from "@/test/network"

import { StudioScreen } from "./studio-screen"
import { useCamera, useStudio } from "./studio-store"

/*
 * A click on a line opens the section in Details in the right panel, open
 * or not (the owner, 2026-12-13; `map/studio-map.test.tsx` has the map's
 * side). The map draws no WebGL in jsdom, so it is a button here that does
 * what the map's click does: it selects the section, puts the right panel
 * on Details and makes the section the one clicked.
 */

vi.mock("@/data/load-network", async (original) => ({
  ...(await original<typeof import("@/data/load-network")>()),
  loadNetwork: () => Promise.resolve(testNetwork()),
}))
vi.mock("./map/map-area", async () => {
  const { useStudio: store } = await import("./studio-store")
  return {
    MapArea: () => {
      return (
        <button
          onClick={() => {
            store.getState().selectSection("s-1")
            store.getState().setRightTab("details")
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

describe("a click on a line", () => {
  it("opens the right panel on Details for that section", async () => {
    const user = userEvent.setup()
    await act(async () => {
      render(<StudioScreen />)
    })
    expect(details()).toHaveAttribute("aria-hidden", "true")
    await user.click(screen.getByRole("button", { name: "Click a line" }))
    expect(useStudio.getState().selection).toEqual(new Set(["s-1"]))
    expect(details()).not.toHaveAttribute("aria-hidden", "true")
  })
})
