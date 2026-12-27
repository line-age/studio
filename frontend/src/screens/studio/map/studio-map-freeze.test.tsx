import { act, fireEvent, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { Suspense, useImperativeHandle, type ReactNode, type Ref } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { TooltipProvider } from "@/components/ui/tooltip"
import { testNetwork } from "@/test/network"
import { everyRegion } from "@/test/regions"

import { RegionsContext } from "../left-panel-context"
import { StudioDataProvider } from "../studio-data"
import { useCamera, useStudio } from "../studio-store"
import { StudioMap } from "./studio-map"

/*
 * What the map does in each of its modes, held still while its code is taken
 * apart. Temporary: `studio-map.test.tsx` says what the map must do.
 *
 * Mapbox is a plain box that hands its props to the test and answers as a map
 * whose pixel is `project(place)`: ten to a degree, 0, 0 at (100, 200). Its
 * sources and layers are elements, so their order is read from the page.
 */

type Place = [number, number]
interface MapProps {
  children?: ReactNode
  ref?: Ref<unknown>
  cursor?: string
  dragPan?: boolean
  doubleClickZoom?: boolean
  onClick: (event: object) => void
  onDblClick: () => void
  onMouseDown: (event: object) => void
  onMouseMove: (event: object) => void
  onMouseLeave: () => void
  onMoveEnd: (event: object) => void
}

const box = vi.hoisted(() => {
  const holder: { props?: unknown; sources: Record<string, unknown> } = {
    sources: {},
  }
  return holder
})
const project = ([lng, lat]: Place) => ({
  x: 100 + lng * 10,
  y: 200 - lat * 10,
})

const mapbox = {
  project,
  resize: vi.fn(),
  panBy: vi.fn(),
  fitBounds: vi.fn(),
  flyTo: vi.fn(),
  zoomIn: vi.fn(),
  zoomOut: vi.fn(),
  getZoom: () => 6,
  getCenter: () => ({ lng: -97, lat: 35 }),
  getBounds: () => ({
    getWest: () => -100,
    getSouth: () => 30,
    getEast: () => -90,
    getNorth: () => 40,
  }),
  isStyleLoaded: () => true,
}

vi.mock("mapbox-gl/dist/mapbox-gl.css", () => ({}))
vi.mock("react-map-gl/mapbox", () => ({
  default: function MapBox(props: MapProps) {
    box.props = props
    useImperativeHandle(props.ref, () => ({ ...mapbox, getMap: () => mapbox }))
    return <div data-testid="mapbox">{props.children}</div>
  },
  Layer: (props: object) => <i data-layer={JSON.stringify(props)} />,
  Source: ({
    children,
    id,
    data,
  }: {
    children?: ReactNode
    id: string
    data: unknown
  }) => {
    box.sources[id] = data
    return <div data-source={id}>{children}</div>
  },
}))

const map = () => box.props as MapProps
const store = () => useStudio.getState()
const selection = () => [...store().selection]

interface Keys {
  shiftKey?: boolean
  ctrlKey?: boolean
  metaKey?: boolean
  button?: number
}

const at = (
  x: number,
  y: number,
  id: string | null = null,
  keys: Keys = {}
) => ({
  features: id ? [{ properties: { id } }] : [],
  point: { x, y },
  lngLat: { lng: (x - 100) / 10, lat: (200 - y) / 10 },
  originalEvent: {
    button: 0,
    metaKey: false,
    ctrlKey: false,
    shiftKey: false,
    ...keys,
  },
  preventDefault: vi.fn(),
})

const click = (id: string | null, keys: Keys = {}) =>
  act(() => map().onClick(at(100, 100, id, keys)))
const clickAt = (x: number, y: number, keys: Keys = {}) =>
  act(() => map().onClick(at(x, y, null, keys)))
const press = (key: string, more: object = {}) =>
  fireEvent.keyDown(document.body, { key, ...more })

const down = (x: number, y: number, keys: Keys = {}) => {
  const event = at(x, y, null, keys)
  act(() => map().onMouseDown(event))
  return event
}
const move = (x: number, y: number, id: string | null = null) =>
  act(() => map().onMouseMove(at(x, y, id)))

/** Presses at the first corner and drags to the others; the mouse stays down. */
const drag = ([first, ...rest]: Place[]) => {
  down(...first)
  for (const corner of rest) move(...corner)
}
/** A release anywhere on the page, the map or not. */
const release = (keys: Keys = {}) => fireEvent.mouseUp(document.body, keys)

const rectangle = (
  left: number,
  top: number,
  right: number,
  bottom: number
): Place[] => [
  [left, top],
  [right, top],
  [right, bottom],
  [left, bottom],
]
/** Round Alder to Birch and Birch to Cedar, and nothing else. */
const ROUND_NORTH = rectangle(90, 80, 130, 110)
/** Round Dale to Elm and the old route. */
const ROUND_SOUTH = rectangle(90, 290, 130, 320)
const ROUND_NOTHING = rectangle(400, 400, 450, 450)

const loop = () => document.querySelector("svg polygon")
const bar = () => screen.queryByRole("group", { name: "Selection" })
const pickBar = () => screen.queryByRole("group", { name: "Pick on the map" })
const measurement = () => screen.queryByRole("status", { name: "Measurement" })
const search = () => screen.queryByRole("search", { name: "Search a place" })
const tile = (name: string) => screen.getByRole("button", { name })

const drawn = (source: string) =>
  (
    box.sources[source] as {
      features: { properties: { id: string }; geometry: object }[]
    }
  ).features
const lit = () => drawn("pointed").map((f) => f.properties.id)

let resizeBox: () => void = () => {}

async function renderMap() {
  const network = Promise.resolve(testNetwork())
  await act(async () => {
    render(
      <Suspense fallback="Loading">
        <TooltipProvider>
          <RegionsContext value={everyRegion({ right: false })}>
            <StudioDataProvider network={network}>
              <StudioMap token="pk.test" />
            </StudioDataProvider>
          </RegionsContext>
        </TooltipProvider>
      </Suspense>
    )
  })
}

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      callback: () => void
      constructor(callback: () => void) {
        this.callback = callback
      }
      observe(element: Element) {
        if (element.querySelector("[data-testid=mapbox]"))
          resizeBox = this.callback
      }
      unobserve() {}
      disconnect() {}
    }
  )
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
  vi.clearAllMocks()
  localStorage.clear()
  useStudio.setState(useStudio.getInitialState(), true)
  useCamera.setState(useCamera.getInitialState(), true)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe("Select", () => {
  it("replaces the selection with the section clicked, and a second click leaves it", async () => {
    await renderMap()
    click("s-1")
    click("s-3")
    expect(selection()).toEqual(["s-3"])
    click("s-3")
    expect(selection()).toEqual(["s-3"])
    expect(store().clicked).toEqual({ kind: "section", id: "s-3" })
  })

  it.each([
    ["Shift", { shiftKey: true }],
    ["Ctrl", { ctrlKey: true }],
  ])("with %s held, adds a section and takes it off again", async (_, keys) => {
    await renderMap()
    // The first of a set opens like any single selection.
    click("s-1", keys)
    expect(selection()).toEqual(["s-1"])
    expect(store().rightTab).toBe("details")
    act(() => store().setRightTab("history"))
    click("s-3", keys)
    expect(selection()).toEqual(["s-1", "s-3"])
    expect(store().clicked).toEqual({ kind: "selection" })
    expect(store().selectedSectionId).toBe("s-3")
    // Only a plain click turns the panel to Details.
    expect(store().rightTab).toBe("history")
    click("s-3", keys)
    expect(selection()).toEqual(["s-1"])
    expect(store().clicked).toEqual({ kind: "section", id: "s-1" })
    click("s-1", keys)
    expect(selection()).toEqual([])
    expect(store().clicked).toBeNull()
  })

  it("does not add with Cmd off a Mac", async () => {
    await renderMap()
    click("s-1")
    click("s-3", { metaKey: true })
    expect(selection()).toEqual(["s-3"])
  })

  it("on empty map clears, and with the add key held changes nothing", async () => {
    await renderMap()
    click("s-1")
    click(null, { shiftKey: true })
    expect(selection()).toEqual(["s-1"])
    click(null)
    expect(selection()).toEqual([])
  })

  it("lets the map be dragged and zoomed with a double click", async () => {
    await renderMap()
    expect(down(10, 10).preventDefault).not.toHaveBeenCalled()
    expect(map().dragPan).toBe(true)
    expect(map().doubleClickZoom).toBe(true)
  })

  it("forgets the line under the pointer once the pointer leaves the map", async () => {
    await renderMap()
    move(100, 100, "s-1")
    expect(lit()).toEqual(["s-1"])
    act(() => map().onMouseLeave())
    expect(lit()).toEqual([])
    expect(map().cursor).toBe("grab")
  })
})

describe("the place clicked, while a panel slides over the map", () => {
  it("is kept on the map after a click on a section", async () => {
    await renderMap()
    act(() => map().onClick(at(300, 100, "s-1")))
    act(() => resizeBox())
    // jsdom gives the box no size: 72 in from its edge is where it lands.
    expect(mapbox.panBy).toHaveBeenCalledExactlyOnceWith(
      [300 - 72, 100 - 72],
      { duration: 0 },
      { quiet: true }
    )
    expect(mapbox.fitBounds).not.toHaveBeenCalled()
  })

  it("is let go by a press on the map, a click on nothing, or a move to a selection", async () => {
    await renderMap()
    click("s-1")
    down(10, 10)
    act(() => resizeBox())
    expect(mapbox.panBy).not.toHaveBeenCalled()

    click("s-1")
    act(() => store().requestFit([0, 10, 1, 11]))
    expect(mapbox.fitBounds).toHaveBeenLastCalledWith(
      [
        [0, 10],
        [1, 11],
      ],
      { padding: 96, maxZoom: 11, duration: 500 },
      { quiet: true }
    )
    act(() => resizeBox())
    expect(mapbox.panBy).not.toHaveBeenCalled()
    expect(mapbox.fitBounds).toHaveBeenLastCalledWith(
      [
        [0, 10],
        [1, 11],
      ],
      { padding: 96, maxZoom: 11, duration: 0 },
      { quiet: true }
    )
  })

  it("is not set by a click that measures, picks or misses", async () => {
    const user = userEvent.setup()
    await renderMap()
    click(null)
    act(() => store().setAgentPicking(true))
    click("s-1")
    act(() => store().setAgentPicking(false))
    await user.click(tile("Measure"))
    click("s-1")
    act(() => resizeBox())
    expect(mapbox.panBy).not.toHaveBeenCalled()
  })
})

describe("the Lasso", () => {
  const withLasso = async () => {
    await renderMap()
    act(() => store().setTool("lasso"))
  }

  it("takes the press from the map, and draws from the second point on", async () => {
    await withLasso()
    expect(map().cursor).toBe("crosshair")
    expect(map().dragPan).toBe(false)
    expect(down(10, 10).preventDefault).toHaveBeenCalledOnce()
    expect(loop()).toBeNull()
    // Under two pixels is no move.
    move(11, 10)
    expect(loop()).toBeNull()
    move(20, 10)
    move(20, 30)
    expect(loop()).toHaveAttribute("points", "10,10 20,10 20,30")
  })

  it.each([
    ["the right button", { button: 2 }],
    ["Ctrl held", { ctrlKey: true }],
  ])("does not start with %s", async (_, keys) => {
    await withLasso()
    expect(down(10, 10, keys).preventDefault).not.toHaveBeenCalled()
    move(60, 60)
    expect(loop()).toBeNull()
  })

  it("released outside the map, selects what the loop caught and hands back Select", async () => {
    await withLasso()
    act(() => store().setRightTab("history"))
    drag(ROUND_NORTH)
    release()
    expect(loop()).toBeNull()
    expect(selection()).toEqual(["s-1", "s-2"])
    expect(store().clicked).toEqual({ kind: "selection" })
    expect(store().tool).toBe("select")
    expect(store().rightTab).toBe("history")
  })

  it("replaces the selection, or adds to it with Shift held at the release", async () => {
    await withLasso()
    act(() => store().select(["s-1", "s-4"]))
    drag(ROUND_NORTH)
    release({ shiftKey: true })
    expect(selection()).toEqual(["s-1", "s-4", "s-2"])
    act(() => store().setTool("lasso"))
    drag(ROUND_SOUTH)
    release({ ctrlKey: true })
    expect(selection()).toEqual(["s-5", "s-3"])
  })

  it("that catches nothing changes nothing and stays in hand", async () => {
    await withLasso()
    act(() => store().select(["s-1"]))
    drag(ROUND_NOTHING)
    release()
    expect(loop()).toBeNull()
    expect(selection()).toEqual(["s-1"])
    expect(store().tool).toBe("lasso")
  })

  it("does not catch the faint rest of the network", async () => {
    await withLasso()
    act(() => store().choose({ kind: "pipeline", id: "p-1" }))
    drag(ROUND_SOUTH)
    release()
    expect(selection()).toEqual([])
    expect(store().tool).toBe("lasso")
  })

  it("does not let the click that follows its release select or clear", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    await withLasso()
    drag(ROUND_NORTH)
    release()
    click("s-3")
    click(null)
    expect(selection()).toEqual(["s-1", "s-2"])
    act(() => vi.advanceTimersByTime(1))
    click("s-3")
    expect(selection()).toEqual(["s-3"])
  })

  it("in hand, a click selects nothing and clears nothing, with the add key or without", async () => {
    await withLasso()
    act(() => store().select(["s-1"]))
    click("s-3")
    click("s-3", { shiftKey: true })
    click(null)
    expect(selection()).toEqual(["s-1"])
  })

  it("dropped with Esc, ends for good: the release after it catches nothing", async () => {
    await withLasso()
    drag(ROUND_NORTH)
    press("Escape")
    release()
    expect(selection()).toEqual([])
  })

  it("lights no line while the loop is drawn", async () => {
    await withLasso()
    act(() => store().setAgentPicking(true))
    drag(ROUND_NORTH)
    move(100, 100, "s-1")
    expect(lit()).toEqual([])
    release()
    move(100, 100, "s-1")
    expect(lit()).toEqual(["s-1"])
  })
})

describe("measuring", () => {
  const withMeasure = async () => {
    await renderMap()
    fireEvent.click(tile("Measure"))
  }
  type Drawn = { geometry: { type: string; coordinates: unknown } }
  const path = () =>
    (drawn("measure") as unknown as Drawn[]).map((f) => f.geometry)

  it("runs the line on to the pointer, and draws a point per click", async () => {
    await withMeasure()
    expect(map().cursor).toBe("crosshair")
    clickAt(100, 200)
    expect(measurement()).toHaveTextContent("Click the map to start measuring")
    move(100, 190)
    expect(measurement()).toHaveTextContent("111 km")
    expect(path()).toEqual([
      {
        type: "LineString",
        coordinates: [
          [0, 0],
          [0, 1],
        ],
      },
      { type: "Point", coordinates: [0, 0] },
    ])
  })

  it("ends with a double click, which does not zoom, and drops the point it doubled", async () => {
    await withMeasure()
    expect(map().doubleClickZoom).toBe(false)
    clickAt(100, 200)
    clickAt(100, 190)
    clickAt(100, 190)
    act(() => map().onDblClick())
    expect(measurement()).toHaveTextContent("Press Measure again to clear it")
    expect(path()).toHaveLength(3)
    expect(map().doubleClickZoom).toBe(true)
    expect(map().cursor).toBe("grab")
    move(500, 500)
    expect(measurement()).toHaveTextContent("111 km")
  })

  it("is not started by a double click", async () => {
    await renderMap()
    act(() => map().onDblClick())
    expect(measurement()).toBeNull()
  })

  it("takes every click: with the add key, on a section, with the Lasso or while picking", async () => {
    await withMeasure()
    act(() => store().select(["s-4"]))
    click("s-1")
    click("s-1", { shiftKey: true })
    act(() => store().setTool("lasso"))
    click("s-1")
    act(() => store().setAgentPicking(true))
    click("s-1")
    expect(path()).toHaveLength(5)
    expect(selection()).toEqual(["s-4"])
    expect(store().agentAttachments).toEqual([])
  })

  it("with the Lasso in hand, the click after a loop still adds a point", async () => {
    await withMeasure()
    act(() => store().setTool("lasso"))
    drag(ROUND_NORTH)
    expect(loop()).not.toBeNull()
    release()
    clickAt(100, 200)
    expect(selection()).toEqual(["s-1", "s-2"])
    expect(path()).toHaveLength(2)
  })

  it("takes Enter only while it runs, so it does not also press a button", async () => {
    await renderMap()
    // fireEvent answers false when the default was prevented.
    expect(press("Enter")).toBe(true)
    fireEvent.click(tile("Measure"))
    clickAt(100, 200)
    expect(press("Enter")).toBe(false)
    expect(measurement()).toHaveTextContent("Press Measure again to clear it")
    expect(press("Enter")).toBe(true)
  })

  it("starts afresh: neither the last points nor the last pointer", async () => {
    await withMeasure()
    clickAt(100, 200)
    move(100, 190)
    fireEvent.click(tile("Measure"))
    expect(measurement()).toBeNull()
    fireEvent.click(tile("Measure"))
    clickAt(100, 200)
    expect(measurement()).toHaveTextContent("Click the map to start measuring")
  })
})

describe("picking for the Agent", () => {
  const onQuestion = () => within(pickBar()!).getByRole("status").textContent
  const picking = async () => {
    await renderMap()
    act(() => {
      store().select(["s-4"])
      store().setAgentPicking(true)
    })
  }

  it.each([
    ["a click", {}],
    ["a click with the add key", { shiftKey: true }],
  ])("%s puts a section on the question, then off it", async (_, keys) => {
    await picking()
    expect(bar()).toBeNull()
    click("s-1", keys)
    expect(store().agentAttachments).toEqual([
      { pipelineId: "p-1", sectionIds: ["s-1"] },
    ])
    expect(onQuestion()).toMatch(/1 on it$/)
    expect(lit()).toEqual(["s-1"])
    click("s-1", keys)
    expect(store().agentAttachments).toEqual([])
    expect(onQuestion()).toMatch(/0 on it$/)
    expect(selection()).toEqual(["s-4"])
    expect(store().clicked).toEqual({ kind: "section", id: "s-4" })
  })

  it("takes one section off a whole pipeline, and leaves its others", async () => {
    await picking()
    act(() => store().askAgent([{ pipelineId: "p-1", sectionIds: "all" }]))
    act(() => store().setAgentPicking(true))
    click("s-1")
    expect(store().agentAttachments).toEqual([
      { pipelineId: "p-1", sectionIds: ["s-2"] },
    ])
  })

  it("puts on a section in no pipeline, under the row it is listed in", async () => {
    await picking()
    click("s-4")
    expect(store().agentAttachments).toHaveLength(1)
    expect(store().agentAttachments[0].sectionIds).toEqual(["s-4"])
    click("s-4")
    expect(store().agentAttachments).toEqual([])
  })

  it("does nothing on empty map", async () => {
    await picking()
    click(null)
    expect(store().agentAttachments).toEqual([])
    expect(selection()).toEqual(["s-4"])
  })

  it("works with the Lasso in hand, whose loop still selects", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    await picking()
    act(() => store().setTool("lasso"))
    move(100, 100, "s-3")
    expect(lit()).toEqual(["s-3"])
    click("s-3")
    expect(store().agentAttachments).toHaveLength(1)
    drag(ROUND_NORTH)
    release()
    click("s-1")
    expect(selection()).toEqual(["s-1", "s-2"])
    expect(store().agentAttachments).toHaveLength(1)
  })

  it("stops lighting what is on the question once it ends", async () => {
    await picking()
    click("s-1")
    act(() => store().setAgentPicking(false))
    expect(lit()).toEqual([])
    expect(bar()).not.toBeNull()
  })
})

describe("the place search", () => {
  const found = (bbox?: [number, number, number, number]) =>
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(
        new Response(
          JSON.stringify({
            features: [
              {
                properties: {
                  mapbox_id: "place-1",
                  name: "Alder Springs",
                  coordinates: { longitude: -97, latitude: 36 },
                  bbox,
                },
              },
            ],
          })
        )
      )
    )
  const pick = async () => {
    const user = userEvent.setup()
    await renderMap()
    act(() => store().select(["s-1"]))
    await user.click(tile("Search a place"))
    await user.keyboard("vl")
    await user.click(await screen.findByRole("option", { name: /Alder/ }))
  }

  it("goes to a place's extent quietly, closes, and leaves the tool and the selection", async () => {
    found([-98, 35, -96, 37])
    await pick()
    expect(mapbox.fitBounds).toHaveBeenCalledExactlyOnceWith(
      [
        [-98, 35],
        [-96, 37],
      ],
      { padding: 64, maxZoom: 12, duration: 800 },
      { quiet: true }
    )
    expect(search()).toBeNull()
    expect(store().tool).toBe("select")
    expect(selection()).toEqual(["s-1"])
  })

  it("flies to a place with no extent", async () => {
    found()
    await pick()
    expect(mapbox.flyTo).toHaveBeenCalledExactlyOnceWith(
      { center: [-97, 36], zoom: 12, duration: 800 },
      { quiet: true }
    )
    expect(search()).toBeNull()
  })

  it("ranks by where the map is when the search goes out", async () => {
    found()
    await pick()
    const asked = vi.mocked(fetch).mock.calls[0][0]
    expect(new URL(String(asked)).searchParams.get("proximity")).toBe("-97,35")
  })

  it("open, leaves clicks and the Lasso as they are", async () => {
    await renderMap()
    fireEvent.click(tile("Search a place"))
    click("s-1")
    click("s-3", { shiftKey: true })
    expect(selection()).toEqual(["s-1", "s-3"])
    act(() => store().setTool("lasso"))
    drag(ROUND_NORTH)
    release()
    expect(selection()).toEqual(["s-1", "s-2"])
    expect(search()).not.toBeNull()
  })
})

describe("the keys", () => {
  it("Esc closes one thing at a time: the loop, picking, the search, the measurement, the bar, the Lasso", async () => {
    await renderMap()
    fireEvent.click(tile("Measure"))
    fireEvent.click(tile("Search a place"))
    act(() => {
      store().select(["s-1"])
      store().setTool("lasso")
      store().setAgentPicking(true)
    })
    drag(ROUND_NORTH)

    const open = () => ({
      loop: loop() !== null,
      picking: pickBar() !== null,
      search: search() !== null,
      measurement: measurement() !== null,
      // The pick bar stands in the selection bar's place.
      bar: bar() !== null,
      lasso: store().tool === "lasso",
    })
    const all = {
      loop: true,
      picking: true,
      search: true,
      measurement: true,
      bar: false,
      lasso: true,
    }
    expect(open()).toEqual(all)
    press("Escape")
    expect(open()).toEqual({ ...all, loop: false })
    press("Escape")
    const picked = { ...all, loop: false, picking: false, bar: true }
    expect(open()).toEqual(picked)
    press("Escape")
    expect(open()).toEqual({ ...picked, search: false })
    press("Escape")
    expect(open()).toEqual({ ...picked, search: false, measurement: false })
    press("Escape")
    const last = { ...picked, search: false, measurement: false, bar: false }
    expect(open()).toEqual(last)
    press("Escape")
    expect(open()).toEqual({ ...last, lasso: false })
    press("Escape")
    expect(open()).toEqual({ ...last, lasso: false })
    // None of it touched the selection.
    expect(selection()).toEqual(["s-1"])
  })

  it("Esc clears an ended measurement too", async () => {
    await renderMap()
    fireEvent.click(tile("Measure"))
    press("Enter")
    press("Escape")
    expect(measurement()).toBeNull()
  })

  it("V and L change the tool, small or capital, and leave a loop and a measurement", async () => {
    await renderMap()
    fireEvent.click(tile("Measure"))
    press("l")
    expect(store().tool).toBe("lasso")
    press("V")
    expect(store().tool).toBe("select")
    press("L")
    drag(ROUND_NORTH)
    press("v")
    expect(store().tool).toBe("select")
    expect(loop()).not.toBeNull()
    expect(measurement()).not.toBeNull()
  })

  it.each(["metaKey", "ctrlKey", "altKey"])(
    "do nothing with %s held",
    async (held) => {
      await renderMap()
      act(() => store().select(["s-1"]))
      press("l", { [held]: true })
      expect(store().tool).toBe("select")
      press("Escape", { [held]: true })
      expect(bar()).not.toBeNull()
    }
  )

  it("do nothing typed in a field", async () => {
    await renderMap()
    act(() => store().select(["s-1"]))
    const field = document.createElement("textarea")
    document.body.append(field)
    for (const key of ["l", "Escape"]) fireEvent.keyDown(field, { key })
    field.remove()
    expect(store().tool).toBe("select")
    expect(bar()).not.toBeNull()
  })
})

describe("what the map is given to draw", () => {
  it("keeps every source and layer, in order, with its look", async () => {
    // jsdom has no tokens: each stands for itself, so a mix-up shows.
    const tokens = [
      "--foreground",
      "--off-foreground",
      "--state-proposed",
      "--map-selected",
      "--background",
    ]
    const root = document.documentElement.style
    for (const token of tokens) root.setProperty(token, `token${token}`)
    await renderMap()
    for (const token of tokens) root.removeProperty(token)
    fireEvent.click(tile("Measure"))
    const given = [...document.querySelectorAll("[data-source]")].map(
      (source) => ({
        source: source.getAttribute("data-source"),
        layers: [...source.querySelectorAll("[data-layer]")].map(
          (layer) => JSON.parse(layer.getAttribute("data-layer")!) as object
        ),
      })
    )
    expect(given).toMatchInlineSnapshot(`
      [
        {
          "layers": [
            {
              "id": "sections-pointed",
              "layout": {
                "line-cap": "round",
                "line-join": "round",
              },
              "paint": {
                "line-color": "token--map-selected",
                "line-opacity": 0.25,
                "line-width": 11,
              },
              "type": "line",
            },
          ],
          "source": "pointed",
        },
        {
          "layers": [
            {
              "filter": [
                "==",
                [
                  "get",
                  "faint",
                ],
                true,
              ],
              "id": "sections-faint",
              "layout": {
                "line-cap": "round",
                "line-join": "round",
              },
              "paint": {
                "line-color": "token--off-foreground",
                "line-width": [
                  "interpolate",
                  [
                    "linear",
                  ],
                  [
                    "zoom",
                  ],
                  4,
                  [
                    "case",
                    [
                      "get",
                      "placed",
                    ],
                    1.5,
                    0.75,
                  ],
                  7,
                  [
                    "case",
                    [
                      "get",
                      "placed",
                    ],
                    3,
                    1.5,
                  ],
                ],
              },
              "type": "line",
            },
            {
              "filter": [
                "all",
                [
                  "==",
                  [
                    "get",
                    "faint",
                  ],
                  false,
                ],
                [
                  "==",
                  [
                    "get",
                    "unknown",
                  ],
                  false,
                ],
              ],
              "id": "sections-solid",
              "layout": {
                "line-cap": "round",
                "line-join": "round",
              },
              "paint": {
                "line-color": [
                  "get",
                  "color",
                ],
                "line-opacity": 1,
                "line-width": [
                  "interpolate",
                  [
                    "linear",
                  ],
                  [
                    "zoom",
                  ],
                  4,
                  [
                    "case",
                    [
                      "get",
                      "placed",
                    ],
                    1.5,
                    0.75,
                  ],
                  7,
                  [
                    "case",
                    [
                      "get",
                      "placed",
                    ],
                    3,
                    1.5,
                  ],
                ],
              },
              "type": "line",
            },
            {
              "filter": [
                "all",
                [
                  "==",
                  [
                    "get",
                    "faint",
                  ],
                  false,
                ],
                [
                  "==",
                  [
                    "get",
                    "unknown",
                  ],
                  true,
                ],
              ],
              "id": "sections-dotted",
              "layout": {
                "line-cap": "round",
                "line-join": "round",
              },
              "paint": {
                "line-color": [
                  "get",
                  "color",
                ],
                "line-dasharray": [
                  0.1,
                  2.5,
                ],
                "line-opacity": 1,
                "line-width": [
                  "interpolate",
                  [
                    "linear",
                  ],
                  [
                    "zoom",
                  ],
                  4,
                  [
                    "case",
                    [
                      "get",
                      "placed",
                    ],
                    1.5,
                    0.75,
                  ],
                  7,
                  [
                    "case",
                    [
                      "get",
                      "placed",
                    ],
                    3,
                    1.5,
                  ],
                ],
              },
              "type": "line",
            },
            {
              "filter": [
                "!=",
                [
                  "get",
                  "label",
                ],
                "",
              ],
              "id": "sections-label",
              "layout": {
                "symbol-placement": "line",
                "symbol-spacing": 320,
                "text-anchor": "bottom",
                "text-field": [
                  "get",
                  "label",
                ],
                "text-font": [
                  "DIN Pro Medium",
                  "Arial Unicode MS Regular",
                ],
                "text-offset": [
                  0,
                  -0.35,
                ],
                "text-size": 11,
              },
              "paint": {
                "text-color": "token--foreground",
                "text-halo-color": "token--background",
                "text-halo-width": 1.5,
              },
              "type": "symbol",
            },
            {
              "id": "sections-hit",
              "paint": {
                "line-color": "token--foreground",
                "line-opacity": 0,
                "line-width": 14,
              },
              "type": "line",
            },
          ],
          "source": "sections",
        },
        {
          "layers": [
            {
              "id": "sections-selected-band",
              "layout": {
                "line-cap": "round",
                "line-join": "round",
              },
              "paint": {
                "line-color": "token--map-selected",
                "line-width": [
                  "interpolate",
                  [
                    "linear",
                  ],
                  [
                    "zoom",
                  ],
                  4,
                  [
                    "case",
                    [
                      "get",
                      "placed",
                    ],
                    6.5,
                    5.75,
                  ],
                  7,
                  [
                    "case",
                    [
                      "get",
                      "placed",
                    ],
                    8,
                    6.5,
                  ],
                ],
              },
              "type": "line",
            },
            {
              "id": "sections-selected-gap",
              "layout": {
                "line-cap": "round",
                "line-join": "round",
              },
              "paint": {
                "line-color": "token--background",
                "line-width": [
                  "interpolate",
                  [
                    "linear",
                  ],
                  [
                    "zoom",
                  ],
                  4,
                  [
                    "case",
                    [
                      "get",
                      "placed",
                    ],
                    4.5,
                    3.75,
                  ],
                  7,
                  [
                    "case",
                    [
                      "get",
                      "placed",
                    ],
                    6,
                    4.5,
                  ],
                ],
              },
              "type": "line",
            },
            {
              "filter": [
                "==",
                [
                  "get",
                  "unknown",
                ],
                true,
              ],
              "id": "sections-selected-tint",
              "layout": {
                "line-cap": "round",
                "line-join": "round",
              },
              "paint": {
                "line-color": [
                  "get",
                  "color",
                ],
                "line-opacity": 0.45,
                "line-width": [
                  "interpolate",
                  [
                    "linear",
                  ],
                  [
                    "zoom",
                  ],
                  4,
                  [
                    "case",
                    [
                      "get",
                      "placed",
                    ],
                    1.5,
                    0.75,
                  ],
                  7,
                  [
                    "case",
                    [
                      "get",
                      "placed",
                    ],
                    3,
                    1.5,
                  ],
                ],
              },
              "type": "line",
            },
            {
              "filter": [
                "==",
                [
                  "get",
                  "unknown",
                ],
                false,
              ],
              "id": "sections-selected-solid",
              "layout": {
                "line-cap": "round",
                "line-join": "round",
              },
              "paint": {
                "line-color": [
                  "get",
                  "color",
                ],
                "line-width": [
                  "interpolate",
                  [
                    "linear",
                  ],
                  [
                    "zoom",
                  ],
                  4,
                  [
                    "case",
                    [
                      "get",
                      "placed",
                    ],
                    1.5,
                    0.75,
                  ],
                  7,
                  [
                    "case",
                    [
                      "get",
                      "placed",
                    ],
                    3,
                    1.5,
                  ],
                ],
              },
              "type": "line",
            },
            {
              "filter": [
                "==",
                [
                  "get",
                  "unknown",
                ],
                true,
              ],
              "id": "sections-selected-dotted",
              "layout": {
                "line-cap": "round",
                "line-join": "round",
              },
              "paint": {
                "line-color": [
                  "get",
                  "color",
                ],
                "line-dasharray": [
                  0.1,
                  2.5,
                ],
                "line-width": [
                  "interpolate",
                  [
                    "linear",
                  ],
                  [
                    "zoom",
                  ],
                  4,
                  [
                    "case",
                    [
                      "get",
                      "placed",
                    ],
                    1.5,
                    0.75,
                  ],
                  7,
                  [
                    "case",
                    [
                      "get",
                      "placed",
                    ],
                    3,
                    1.5,
                  ],
                ],
              },
              "type": "line",
            },
          ],
          "source": "selected",
        },
        {
          "layers": [
            {
              "filter": [
                "==",
                [
                  "geometry-type",
                ],
                "LineString",
              ],
              "id": "measure-line",
              "layout": {
                "line-cap": "round",
                "line-join": "round",
              },
              "paint": {
                "line-color": "token--foreground",
                "line-width": 2,
              },
              "type": "line",
            },
            {
              "filter": [
                "==",
                [
                  "geometry-type",
                ],
                "Point",
              ],
              "id": "measure-points",
              "paint": {
                "circle-color": "token--background",
                "circle-radius": 3.5,
                "circle-stroke-color": "token--foreground",
                "circle-stroke-width": 2,
              },
              "type": "circle",
            },
          ],
          "source": "measure",
        },
        {
          "layers": [
            {
              "id": "proposed-paths",
              "paint": {
                "line-color": "token--state-proposed",
                "line-dasharray": [
                  3,
                  3,
                ],
                "line-width": 2,
              },
              "type": "line",
            },
          ],
          "source": "proposed",
        },
      ]
    `)
  })

  it("draws the sections, the selection and the proposed, each from its own source", async () => {
    await renderMap()
    act(() => {
      store().select(["s-3"])
      store().toggleHidden("p-2")
    })
    expect(drawn("sections").map((f) => f.properties.id)).toEqual([
      "s-1",
      "s-2",
      "s-4",
    ])
    // A hidden pipeline's section is still drawn while it is selected.
    expect(drawn("selected").map((f) => f.properties.id)).toEqual(["s-3"])
    expect(drawn("proposed")).toEqual([])
  })

  it("leaves the sections' source alone while the pointer moves and the selection changes", async () => {
    await renderMap()
    const before = box.sources.sections
    move(100, 100, "s-1")
    click("s-1")
    act(() => map().onMoveEnd({}))
    expect(box.sources.sections).toBe(before)
    const selected = box.sources.selected
    move(100, 100, "s-3")
    expect(box.sources.selected).toBe(selected)
  })
})
