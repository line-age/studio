import { act, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { Suspense, type ReactNode } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { TooltipProvider } from "@/components/ui/tooltip"
import { everyRegion } from "@/test/regions"
import { testNetwork } from "@/test/network"

import type { Region } from "../left-panel-context"
import { RegionsContext } from "../left-panel-context"
import { StudioDataProvider } from "../studio-data"
import { useCamera, useStudio } from "../studio-store"
import { StudioMap } from "./studio-map"

/*
 * A click on a section's line, as the redesign's click table has it ("On the
 * map", `59:2462`). jsdom draws no WebGL, so Mapbox is a plain box here that
 * hands its click handler to the test: a click is a feature under the
 * pointer, as Mapbox would report it.
 */

const map = vi.hoisted(() => {
  const holder: { click?: (event: object) => void } = {}
  return holder
})

vi.mock("mapbox-gl/dist/mapbox-gl.css", () => ({}))
vi.mock("react-map-gl/mapbox", () => ({
  default: ({
    children,
    onClick,
  }: {
    children?: ReactNode
    onClick?: (event: object) => void
  }) => {
    map.click = onClick
    return <div>{children}</div>
  },
  Layer: () => null,
  Source: ({ children }: { children?: ReactNode }) => <>{children}</>,
}))

const clickLine = (id: string | null, keys: { shiftKey?: boolean } = {}) =>
  act(() =>
    map.click?.({
      features: id ? [{ properties: { id } }] : [],
      point: { x: 0, y: 0 },
      originalEvent: {
        metaKey: false,
        ctrlKey: false,
        shiftKey: false,
        ...keys,
      },
    })
  )

const shown: Region[] = []

async function renderMap() {
  const network = Promise.resolve(testNetwork())
  await act(async () => {
    render(
      <Suspense fallback="Loading">
        <TooltipProvider>
          <RegionsContext
            value={everyRegion({ show: (region) => shown.push(region) })}
          >
            <StudioDataProvider network={network}>
              <StudioMap token="pk.test" />
            </StudioDataProvider>
          </RegionsContext>
        </TooltipProvider>
      </Suspense>
    )
  })
}

const card = () => screen.queryByRole("region", { name: /^Section / })

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  )
  shown.length = 0
  localStorage.clear()
  useStudio.setState(useStudio.getInitialState(), true)
  useCamera.setState(useCamera.getInitialState(), true)
})

describe("a click on a section's line", () => {
  it("selects it, opens its card with each fact, and shows it in Details", async () => {
    await renderMap()
    expect(card()).toBeNull()
    clickLine("s-1")
    const opened = within(card()!)
    expect(
      opened.getByRole("heading", { name: "Alder to Birch" })
    ).toBeVisible()
    for (const label of [
      "Code",
      "Pipeline",
      "Owner",
      "Operator",
      "Diameter",
      "First seen",
      "Last seen",
      "Length",
    ]) {
      expect(opened.getByText(label)).toBeVisible()
    }
    expect(opened.getByText("S-0001")).toBeVisible()
    expect(opened.getByText("12 in")).toBeVisible()
    expect(useStudio.getState().selection).toEqual(new Set(["s-1"]))
    expect(useStudio.getState().clicked).toEqual({ kind: "section", id: "s-1" })
  })

  it("says Unknown for a fact nothing cites", async () => {
    await renderMap()
    clickLine("s-4")
    expect(within(card()!).getAllByText("Unknown").length).toBeGreaterThan(0)
    expect(within(card()!).getByText("In no pipeline")).toBeVisible()
  })

  it("closes with Close, and the map tile brings it back", async () => {
    const user = userEvent.setup()
    await renderMap()
    clickLine("s-1")
    await user.click(within(card()!).getByRole("button", { name: "Close" }))
    expect(card()).toBeNull()
    // Still selected: only the card went.
    expect(useStudio.getState().selection).toEqual(new Set(["s-1"]))
    await user.click(
      screen.getByRole("button", { name: "Show the section's card" })
    )
    expect(card()).not.toBeNull()
  })

  it("docks into the right panel: the card closes and Details shows it", async () => {
    const user = userEvent.setup()
    await renderMap()
    clickLine("s-2")
    await user.click(
      within(card()!).getByRole("button", { name: "Dock in the right panel" })
    )
    expect(card()).toBeNull()
    expect(shown).toContain("right")
    expect(useStudio.getState().clicked).toEqual({ kind: "section", id: "s-2" })
  })

  it("opens the pipeline in Details from its link, without choosing it", async () => {
    const user = userEvent.setup()
    await renderMap()
    clickLine("s-1")
    await user.click(
      within(card()!).getByRole("button", { name: "North line" })
    )
    expect(useStudio.getState().clicked).toEqual({
      kind: "pipeline",
      id: "p-1",
    })
    expect(useStudio.getState().chosen).toEqual({ kind: "all" })
  })

  it("closes with Esc", async () => {
    const user = userEvent.setup()
    await renderMap()
    clickLine("s-1")
    await user.keyboard("{Escape}")
    expect(card()).toBeNull()
  })

  it("selects a faint line too, while a pipeline is chosen", async () => {
    await renderMap()
    act(() => useStudio.getState().choose({ kind: "pipeline", id: "p-1" }))
    clickLine("s-3")
    expect(useStudio.getState().selection).toEqual(new Set(["s-3"]))
    expect(card()).not.toBeNull()
  })
})

describe("selecting several on the map", () => {
  it("adds with Shift and shows the selection bar in place of the card", async () => {
    await renderMap()
    clickLine("s-1")
    clickLine("s-3", { shiftKey: true })
    expect(useStudio.getState().selection).toEqual(new Set(["s-1", "s-3"]))
    expect(card()).toBeNull()
    const bar = screen.getByRole("group", { name: "Selection" })
    expect(within(bar).getByRole("status")).toHaveTextContent(
      "2 sections selected"
    )
    expect(within(bar).getByRole("status")).toHaveTextContent(
      "across 2 pipelines"
    )
    expect(useStudio.getState().clicked).toEqual({ kind: "selection" })
  })

  it("empties the selection with Clear, and Details falls back", async () => {
    const user = userEvent.setup()
    await renderMap()
    clickLine("s-1")
    clickLine("s-3", { shiftKey: true })
    await user.click(screen.getByRole("button", { name: "Clear" }))
    expect(useStudio.getState().selection.size).toBe(0)
    expect(useStudio.getState().clicked).toBeNull()
    expect(screen.queryByRole("group", { name: "Selection" })).toBeNull()
  })

  it("says how many are on a hidden pipeline, and Show brings it back", async () => {
    const user = userEvent.setup()
    await renderMap()
    act(() => {
      useStudio.getState().toggleHidden("p-2")
      useStudio.getState().select(["s-1", "s-3"])
    })
    const bar = screen.getByRole("group", { name: "Selection" })
    expect(bar).toHaveTextContent("1 on a hidden pipeline")
    await user.click(within(bar).getByRole("button", { name: "Show" }))
    expect(useStudio.getState().hiddenPipelines.has("p-2")).toBe(false)
  })
})

describe("the tools on the map, as drawn", () => {
  it("has the zoom control, the tool bar and the tiles, and none of the old controls", async () => {
    await renderMap()
    expect(screen.getByRole("button", { name: "Zoom in" })).toBeVisible()
    expect(screen.getByRole("button", { name: "Zoom out" })).toBeVisible()
    expect(screen.getByRole("toolbar", { name: "Map tools" })).toBeVisible()
    expect(screen.getByRole("region", { name: "Map key" })).toBeVisible()
    expect(
      screen.getByRole("button", { name: "Search a place: not built yet" })
    ).toBeVisible()
    expect(screen.queryByRole("button", { name: "Reset north" })).toBeNull()
    expect(screen.queryByRole("button", { name: "Map key" })).toBeNull()
    expect(
      screen.queryByRole("button", { name: "List follows the map" })
    ).toBeNull()
  })

  it("changes the tool from the bar's chevron", async () => {
    const user = userEvent.setup()
    await renderMap()
    await user.click(screen.getByRole("button", { name: "Change the tool" }))
    await user.click(
      await screen.findByRole("menuitemradio", { name: /Lasso/ })
    )
    expect(useStudio.getState().tool).toBe("lasso")
    expect(screen.getByRole("button", { name: "Lasso (L)" })).toBeVisible()
  })
})
