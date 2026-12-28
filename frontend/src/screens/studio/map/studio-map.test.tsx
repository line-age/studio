import { act, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { Suspense, type ReactNode } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { TooltipProvider } from "@/components/ui/tooltip"
import { everyRegion } from "@/test/regions"
import { evidenceNetwork, testNetwork } from "@/test/network"

import { RegionsContext } from "../left-panel-context"
import { StudioDataProvider } from "../studio-data"
import { useCamera, useStudio } from "../studio-store"
import { useMapStyle } from "./pipeline-style"
import { escapesUsed, useAgentActivity } from "../agent-activity"
import { StudioMap } from "./studio-map"

/*
 * A click on a section's line, as the redesign's click table has it ("On the
 * map", `59:2462`). jsdom draws no WebGL, so Mapbox is a plain box here that
 * hands its click handler to the test: a click is a feature under the
 * pointer, as Mapbox would report it.
 */

const map = vi.hoisted(() => {
  const holder: {
    click?: (event: object) => void
    down?: (event: object) => void
    move?: (event: object) => void
    dragStart?: () => void
    dragEnd?: () => void
    cursor?: string
    /** What each source was last given to draw, by its id. */
    sources: Record<string, unknown>
  } = { sources: {} }
  return holder
})

vi.mock("mapbox-gl/dist/mapbox-gl.css", () => ({}))
vi.mock("react-map-gl/mapbox", () => ({
  default: ({
    children,
    onClick,
    onMouseDown,
    onMouseMove,
    onDragStart,
    onDragEnd,
    cursor,
  }: {
    children?: ReactNode
    onClick?: (event: object) => void
    onMouseDown?: (event: object) => void
    onMouseMove?: (event: object) => void
    onDragStart?: () => void
    onDragEnd?: () => void
    cursor?: string
  }) => {
    map.click = onClick
    map.down = onMouseDown
    map.move = onMouseMove
    map.dragStart = onDragStart
    map.dragEnd = onDragEnd
    map.cursor = cursor
    return <div>{children}</div>
  },
  Layer: () => null,
  Source: ({
    children,
    id,
    data,
  }: {
    children?: ReactNode
    id: string
    data: unknown
  }) => {
    map.sources[id] = data
    return <>{children}</>
  },
}))

const clickLine = (id: string | null, keys: { shiftKey?: boolean } = {}) =>
  act(() =>
    map.click?.({
      features: id ? [{ properties: { id } }] : [],
      point: { x: 0, y: 0 },
      lngLat: { lng: 0, lat: 0 },
      originalEvent: {
        metaKey: false,
        ctrlKey: false,
        shiftKey: false,
        ...keys,
      },
    })
  )

/** A click on the map at a place, as Mapbox reports it, over no line. */
const clickAt = (lng: number, lat: number) =>
  act(() =>
    map.click?.({
      features: [],
      lngLat: { lng, lat },
      point: { x: 0, y: 0 },
      originalEvent: { metaKey: false, ctrlKey: false, shiftKey: false },
    })
  )

/** The map inside the screen's regions; the right panel closed, as Studio opens. */
async function renderMap({
  right = false,
  data = testNetwork(),
}: { right?: boolean; data?: ReturnType<typeof testNetwork> } = {}) {
  const network = Promise.resolve(data)
  await act(async () => {
    render(
      <Suspense fallback="Loading">
        <TooltipProvider>
          <RegionsContext
            value={everyRegion({
              right,
            })}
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
  localStorage.clear()
  useStudio.setState(useStudio.getInitialState(), true)
  useCamera.setState(useCamera.getInitialState(), true)
})

describe("a click on a section's line", () => {
  it("with the right panel closed, selects it and opens it in Details, with no card on the map", async () => {
    await renderMap()
    clickLine("s-1")
    expect(useStudio.getState().selection).toEqual(new Set(["s-1"]))
    expect(useStudio.getState().clicked).toEqual({ kind: "section", id: "s-1" })
    expect(useStudio.getState().rightTab).toBe("details")
    expect(card()).toBeNull()
    expect(
      screen.queryByRole("button", { name: "Show the section's card" })
    ).toBeNull()
  })

  it("with the right panel on History, turns it to Details", async () => {
    await renderMap({ right: true })
    act(() => useStudio.getState().setRightTab("history"))
    clickLine("s-2")
    expect(useStudio.getState().rightTab).toBe("details")
    expect(useStudio.getState().clicked).toEqual({ kind: "section", id: "s-2" })
    expect(card()).toBeNull()
  })

  it("selects a faint line too, while a pipeline is chosen", async () => {
    await renderMap()
    act(() => useStudio.getState().choose({ kind: "pipeline", id: "p-1" }))
    clickLine("s-3")
    expect(useStudio.getState().selection).toEqual(new Set(["s-3"]))
  })
})

describe("the ends proposed on the fact being read", () => {
  const ends = () =>
    (
      map.sources.proposed as { features: { properties: { id: string } }[] }
    ).features.filter((f) => f.properties.id === "pe-1").length

  it("are drawn while the fact is open in Details, however it was opened", async () => {
    await renderMap({ right: true, data: evidenceNetwork() })
    expect(ends()).toBe(0)
    act(() => useStudio.getState().openCitation("s-6", "Last seen"))
    await waitFor(() => expect(ends()).toBe(1))
    act(() => useStudio.getState().closeCitation())
    expect(ends()).toBe(0)
  })

  it("leave what the map draws alone when the fact has none", async () => {
    await renderMap({ right: true, data: evidenceNetwork() })
    act(() => useStudio.getState().openCitation("s-6", "Last seen"))
    await waitFor(() => expect(ends()).toBe(1))
    act(() => useStudio.getState().openCitation("s-6", "Owner"))
    const drawn = map.sources.proposed
    act(() => useStudio.getState().openCitation("s-6", "Diameter"))
    expect(map.sources.proposed).toBe(drawn)
  })

  it("go once Details reads another section", async () => {
    await renderMap({ right: true, data: evidenceNetwork() })
    act(() => useStudio.getState().openCitation("s-6", "Last seen"))
    await waitFor(() => expect(ends()).toBe(1))
    clickLine("s-1")
    expect(ends()).toBe(0)
  })
})

describe("the line under the pointer", () => {
  const lit = () =>
    (
      map.sources.pointed as { features: { properties: { id: string } }[] }
    ).features.map((f) => f.properties.id)
  const pointAt = (id: string | null) =>
    act(() =>
      map.move?.({
        features: id ? [{ properties: { id } }] : [],
        point: { x: 0, y: 0 },
        lngLat: { lng: 0, lat: 0 },
      })
    )

  it("is lit, and the pointer says it can be clicked", async () => {
    await renderMap()
    expect(lit()).toEqual([])
    expect(map.cursor).toBe("grab")
    pointAt("s-1")
    expect(lit()).toEqual(["s-1"])
    expect(map.cursor).toBe("pointer")
    pointAt(null)
    expect(lit()).toEqual([])
  })

  it("is not lit while the map is dragged, and the hand closes", async () => {
    await renderMap()
    pointAt("s-1")
    act(() => map.dragStart?.())
    expect(lit()).toEqual([])
    expect(map.cursor).toBe("grabbing")
    act(() => map.dragEnd?.())
    expect(map.cursor).toBe("pointer")
  })

  it("is not lit with the Lasso or Measure in hand: a click there selects nothing", async () => {
    const user = userEvent.setup()
    await renderMap()
    pointAt("s-1")
    act(() => useStudio.getState().setTool("lasso"))
    expect(lit()).toEqual([])
    act(() => useStudio.getState().setTool("select"))
    expect(lit()).toEqual(["s-1"])
    await user.click(screen.getByRole("button", { name: "Measure" }))
    expect(lit()).toEqual([])
    expect(map.cursor).toBe("crosshair")
  })

  it("is lit when a row elsewhere is pointed at, unless its line is hidden", async () => {
    await renderMap()
    act(() => useStudio.getState().pointAtMany(["s-1", "s-3"]))
    expect(lit().sort()).toEqual(["s-1", "s-3"])
    act(() => useStudio.getState().toggleHidden("p-2"))
    expect(lit()).toEqual(["s-1"])
  })

  it("is the nearest of two close together, whichever is drawn on top", async () => {
    await renderMap()
    const line = (id: string, y: number) => ({
      properties: { id, faint: false },
      geometry: {
        type: "LineString",
        coordinates: [
          [0, y],
          [100, y],
        ],
      },
    })
    act(() =>
      map.click?.({
        features: [line("s-3", 6), line("s-1", 0)],
        point: { x: 50, y: 1 },
        lngLat: { lng: 0, lat: 0 },
        target: {
          project: ([x, y]: [number, number]) => ({ x, y }),
        },
        originalEvent: { metaKey: false, ctrlKey: false, shiftKey: false },
      })
    )
    expect(useStudio.getState().selection).toEqual(new Set(["s-1"]))
  })
})

describe("selecting several on the map", () => {
  it("shows the selection bar for one section too, until Esc puts it away", async () => {
    const user = userEvent.setup()
    await renderMap()
    clickLine("s-1")
    const bar = screen.getByRole("group", { name: "Selection" })
    expect(within(bar).getByRole("status")).toHaveTextContent(/^1 selected$/)
    expect(
      within(bar).getByRole("button", { name: "Ask the Agent about 1 section" })
    ).toBeVisible()
    await user.click(
      within(bar).getByRole("button", { name: "Selection menu" })
    )
    expect(
      await screen.findByRole("menuitem", { name: "Show on map" })
    ).toBeVisible()
    expect(
      screen.getByRole("menuitem", { name: "Clear selection" })
    ).toBeVisible()
    await user.keyboard("{Escape}")
    await user.keyboard("{Escape}")
    expect(screen.queryByRole("group", { name: "Selection" })).toBeNull()
    expect(useStudio.getState().selection).toEqual(new Set(["s-1"]))
  })

  it("adds with Shift and shows the selection bar", async () => {
    await renderMap()
    clickLine("s-1")
    clickLine("s-3", { shiftKey: true })
    expect(useStudio.getState().selection).toEqual(new Set(["s-1", "s-3"]))
    expect(
      screen.getByRole("button", { name: "Ask the Agent about 2 sections" })
    ).toBeVisible()
    const bar = screen.getByRole("group", { name: "Selection" })
    expect(within(bar).getByRole("status")).toHaveTextContent("2 selected")
    expect(useStudio.getState().clicked).toEqual({ kind: "selection" })
  })

  it("has no Clear: a click on empty map clears the selection, and the bar goes", async () => {
    await renderMap()
    clickLine("s-1")
    clickLine("s-3", { shiftKey: true })
    expect(screen.queryByRole("button", { name: "Clear" })).toBeNull()
    clickLine(null)
    expect(useStudio.getState().selection.size).toBe(0)
    expect(screen.queryByRole("group", { name: "Selection" })).toBeNull()
  })

  it("offers to show the ones on a hidden line, from the selection's menu", async () => {
    const user = userEvent.setup()
    await renderMap()
    act(() => {
      useStudio.getState().toggleHidden("p-2")
      useStudio.getState().select(["s-1", "s-3"])
    })
    const bar = screen.getByRole("group", { name: "Selection" })
    // Nothing about the hidden line on the bar itself: it is in the menu.
    expect(bar).toHaveTextContent(/^2 selected/)
    await user.click(
      within(bar).getByRole("button", { name: "Selection menu" })
    )
    await user.click(
      await screen.findByRole("menuitem", { name: "Show 1 hidden" })
    )
    expect(useStudio.getState().hiddenPipelines.has("p-2")).toBe(false)
  })

  it("keeps only what shows, from the selection's menu", async () => {
    const user = userEvent.setup()
    await renderMap()
    act(() => {
      useStudio.getState().toggleHidden("p-2")
      useStudio.getState().select(["s-1", "s-2", "s-3"])
    })
    const bar = screen.getByRole("group", { name: "Selection" })
    await user.click(
      within(bar).getByRole("button", { name: "Selection menu" })
    )
    await user.click(
      await screen.findByRole("menuitem", { name: "Select only what shows" })
    )
    expect(useStudio.getState().selection).toEqual(new Set(["s-1", "s-2"]))
  })

  it("moves the map to the selection, and clears it, from the selection's menu", async () => {
    const user = userEvent.setup()
    await renderMap()
    act(() => useStudio.getState().select(["s-1", "s-3"]))
    const menu = () =>
      within(screen.getByRole("group", { name: "Selection" })).getByRole(
        "button",
        { name: "Selection menu" }
      )
    expect(
      screen.queryByRole("menuitem", { name: "Select only what shows" })
    ).toBeNull()
    await user.click(menu())
    await user.click(
      await screen.findByRole("menuitem", { name: "Show on map" })
    )
    expect(useStudio.getState().fit).not.toBeNull()
    await user.click(menu())
    await user.click(
      await screen.findByRole("menuitem", { name: "Clear selection" })
    )
    expect(useStudio.getState().selection.size).toBe(0)
    expect(screen.queryByRole("group", { name: "Selection" })).toBeNull()
  })
})

describe("the tools on the map, as drawn", () => {
  it("has the zoom control, the tool bar and the tiles, and none of the old controls", async () => {
    await renderMap()
    expect(screen.getByRole("button", { name: "Zoom in" })).toBeVisible()
    expect(screen.getByRole("button", { name: "Zoom out" })).toBeVisible()
    expect(screen.getByRole("toolbar", { name: "Map tools" })).toBeVisible()
    // The key starts folded to its button.
    expect(screen.getByRole("button", { name: "Map key" })).toBeVisible()
    expect(screen.queryByRole("region", { name: "Map key" })).toBeNull()
    expect(screen.getByRole("button", { name: "Search a place" })).toBeVisible()
    expect(screen.queryByRole("button", { name: /^Bookmark/ })).toBeNull()
    expect(screen.queryByRole("button", { name: "Reset north" })).toBeNull()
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
    // The menu closes: left open, it caught the first press on the map and
    // the Lasso drew nothing.
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull())
  })

  it("leaves no focus on a tile pressed with the mouse, so a key after it draws no ring", async () => {
    const user = userEvent.setup()
    await renderMap()
    const measure = screen.getByRole("button", { name: "Measure" })
    await user.click(measure)
    expect(measure).not.toHaveFocus()
    const zoomIn = screen.getByRole("button", { name: "Zoom in" })
    await user.click(zoomIn)
    expect(zoomIn).not.toHaveFocus()
    // From the keyboard the focus stays where the person put it.
    zoomIn.focus()
    await user.keyboard("{Enter}")
    expect(zoomIn).toHaveFocus()
  })
})

describe("the Lasso", () => {
  const at = (x: number, y: number) => ({
    point: { x, y },
    lngLat: { lng: 0, lat: 0 },
    features: [],
    originalEvent: { button: 0, ctrlKey: false },
    preventDefault: () => {},
  })
  const loop = () => document.querySelector("svg polygon")

  it("draws a loop while the mouse drags, and Esc drops it", async () => {
    const user = userEvent.setup()
    await renderMap()
    act(() => useStudio.getState().setTool("lasso"))
    act(() => map.down?.(at(10, 10)))
    act(() => map.move?.(at(60, 10)))
    act(() => map.move?.(at(60, 60)))
    expect(loop()).not.toBeNull()
    await user.keyboard("{Escape}")
    expect(loop()).toBeNull()
    expect(useStudio.getState().tool).toBe("lasso")
  })

  it("keeps the Lasso while the Agent answers: Esc is to stop it", async () => {
    const user = userEvent.setup()
    await renderMap()
    act(() => {
      useStudio.getState().setTool("lasso")
      useAgentActivity.getState().setActivity("searching")
    })
    await user.keyboard("{Escape}")
    expect(useStudio.getState().tool).toBe("lasso")
    act(() => useAgentActivity.getState().setActivity("idle"))
    await user.keyboard("{Escape}")
    expect(useStudio.getState().tool).toBe("select")
  })

  it("says when Esc closed something of the map's, so the Agent goes on", async () => {
    const user = userEvent.setup()
    await renderMap()
    act(() => useAgentActivity.getState().setActivity("searching"))
    act(() => useStudio.getState().setAgentPicking(true))
    let pressed: Event | undefined
    window.addEventListener("keydown", (event) => (pressed = event), {
      once: true,
    })
    await user.keyboard("{Escape}")
    expect(useStudio.getState().agentPicking).toBe(false)
    expect(pressed && escapesUsed.has(pressed)).toBe(true)
    act(() => useAgentActivity.getState().setActivity("idle"))
  })

  it("draws nothing with the Select tool in hand", async () => {
    await renderMap()
    act(() => map.down?.(at(10, 10)))
    act(() => map.move?.(at(60, 60)))
    expect(loop()).toBeNull()
  })
})

describe("searching a place", () => {
  it("opens a search box beside its tile; Esc or a second press closes it", async () => {
    const user = userEvent.setup()
    await renderMap()
    const tile = screen.getByRole("button", { name: "Search a place" })
    await user.click(tile)
    expect(tile).toHaveAttribute("aria-expanded", "true")
    expect(screen.getByRole("combobox", { name: "Place" })).toHaveFocus()
    await user.keyboard("{Escape}")
    expect(screen.queryByRole("search", { name: "Search a place" })).toBeNull()
    await user.click(tile)
    expect(screen.getByRole("search", { name: "Search a place" })).toBeVisible()
    await user.click(tile)
    expect(screen.queryByRole("search", { name: "Search a place" })).toBeNull()
  })
})

describe("measuring", () => {
  const measurement = () =>
    screen.queryByRole("status", { name: "Measurement" })

  it("adds a point per click and says the distance, without selecting", async () => {
    const user = userEvent.setup()
    await renderMap()
    const tile = screen.getByRole("button", { name: "Measure" })
    await user.click(tile)
    expect(tile).toHaveAttribute("aria-pressed", "true")
    expect(measurement()).toHaveTextContent("Click the map to start measuring")
    clickAt(-90, 35)
    clickAt(-90, 36)
    expect(measurement()).toHaveTextContent("111 km")
    expect(useStudio.getState().selection.size).toBe(0)
  })

  it("ends with Enter, then clicks select again; a second press drops it", async () => {
    const user = userEvent.setup()
    await renderMap()
    await user.click(screen.getByRole("button", { name: "Measure" }))
    clickAt(-90, 35)
    clickAt(-90, 36)
    await user.keyboard("{Enter}")
    expect(measurement()).toHaveTextContent("Press Measure again to clear it")
    clickAt(-89, 36)
    expect(measurement()).toHaveTextContent("111 km")
    clickLine("s-1")
    expect(useStudio.getState().selection).toEqual(new Set(["s-1"]))
    await user.click(screen.getByRole("button", { name: "Measure" }))
    expect(measurement()).toBeNull()
  })

  it("cancels with Esc", async () => {
    const user = userEvent.setup()
    await renderMap()
    await user.click(screen.getByRole("button", { name: "Measure" }))
    clickAt(-90, 35)
    await user.keyboard("{Escape}")
    expect(measurement()).toBeNull()
    expect(screen.getByRole("button", { name: "Measure" })).toHaveAttribute(
      "aria-pressed",
      "false"
    )
  })
})

describe("the chat's colours on the map", () => {
  type Drawn = { features: { properties: { id: string; faint: boolean } }[] }
  const drawn = () =>
    Object.fromEntries(
      (map.sources.sections as Drawn).features.map((f) => [
        f.properties.id,
        f.properties,
      ])
    )

  it("fades every line outside the set, and the key says what the colour means", async () => {
    localStorage.setItem("studio.map-key-open", "1")
    useStudio.setState({
      chatColour: {
        kind: "set",
        sectionIds: new Set(["s-1", "s-2"]),
        label: "North line",
        colour: "red",
        fade: true,
      },
    })
    await renderMap()
    expect(drawn()["s-1"].faint).toBe(false)
    expect(drawn()["s-3"].faint).toBe(true)
    const colours = screen.getByRole("region", {
      name: "Colours from the chat",
    })
    expect(within(colours).getByText("North line")).toBeVisible()
    expect(within(colours).getByText("2")).toBeVisible()
  })

  const LINE = "#192a3c"
  const selectedLooks = () =>
    Object.fromEntries(
      (
        map.sources.selected as {
          features: { properties: { id: string } }[]
        }
      ).features.map((f) => [f.properties.id, f.properties])
    )

  it("keeps a selected line's own colour: the chat's, its pipeline's or the plain one", async () => {
    // The map reads its colours from the tokens; jsdom has none unless set.
    document.documentElement.style.setProperty("--state-rejected", "#eb1414")
    document.documentElement.style.setProperty("--foreground", LINE)
    act(() =>
      useMapStyle
        .getState()
        .set(useStudio.getState().networkKey, "p-2", { color: "#0891a5" })
    )
    useStudio.setState({
      chatColour: {
        kind: "set",
        sectionIds: new Set(["s-1"]),
        label: "North line",
        colour: "red",
        fade: true,
      },
    })
    await renderMap()
    act(() => useStudio.getState().select(["s-1", "s-3", "s-4"]))
    expect(selectedLooks()).toMatchObject({
      "s-1": { color: "#eb1414", faint: false },
      "s-3": { color: "#0891a5", faint: false },
      "s-4": { color: LINE, faint: false },
    })
    document.documentElement.style.removeProperty("--state-rejected")
    document.documentElement.style.removeProperty("--foreground")
    localStorage.clear()
    act(() => useMapStyle.getState().reread())
  })

  it("says nothing of the chat in the key while it has not coloured the map", async () => {
    localStorage.setItem("studio.map-key-open", "1")
    await renderMap()
    expect(Object.values(drawn()).every((f) => !f.faint)).toBe(true)
    expect(
      screen.queryByRole("region", { name: "Colours from the chat" })
    ).toBeNull()
  })
})
