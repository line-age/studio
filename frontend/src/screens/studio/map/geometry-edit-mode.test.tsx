import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import {
  Suspense,
  useImperativeHandle,
  useState,
  type ReactNode,
  type Ref,
} from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"
import { loadScans, type MapScan } from "@/data/scans"
import {
  withClaims,
  type Claim,
  type Geometry,
  type Network,
  type Position,
} from "@/data/schema"
import { testNetwork } from "@/test/network"
import { everyRegion } from "@/test/regions"

import { HistoryPanel } from "../details/history-panel"
import { SectionDetails } from "../details/section-details"
import { RegionsContext } from "../left-panel-context"
import { StudioDataProvider, useStudioData } from "../studio-data"
import { useCamera, useStudio } from "../studio-store"
import { useGeometrySession } from "./geometry-edit-session"
import { StudioMap } from "./studio-map"

/*
 * Editing a section's geometry on the map, as a person does it. jsdom draws
 * no map, so Mapbox is a box here with a hundred pixels to a degree; what is
 * drawn is read from its sources, and the dots are real buttons.
 */

const SCALE = 100
const project = ([lng, lat]: [number, number]) => ({
  x: lng * SCALE,
  y: 2000 - lat * SCALE,
})
const unproject = ([x, y]: [number, number]) => ({
  lng: x / SCALE,
  lat: (2000 - y) / SCALE,
})
const ZOOM = Math.log2((SCALE * 360) / 512)

interface MapProps {
  children?: ReactNode
  ref?: Ref<unknown>
  onClick: (event: object) => void
  onMouseDown: (event: object) => void
  onError: (event: object) => void
}
const box = vi.hoisted(() => {
  const holder: { props?: unknown; sources: Map<string, unknown> } = {
    sources: new Map(),
  }
  return holder
})
const mapbox = {
  project,
  unproject,
  resize: vi.fn(),
  panBy: vi.fn(),
  fitBounds: vi.fn(),
  getZoom: () => ZOOM,
  getCanvas: () => document.createElement("canvas"),
  isStyleLoaded: () => false,
}

vi.mock("mapbox-gl/dist/mapbox-gl.css", () => ({}))
vi.mock("@/data/scans", () => ({ loadScans: vi.fn() }))
vi.mock("react-map-gl/mapbox", async () => {
  const { useEffect } = await import("react")
  return {
    default: function MapBox(props: MapProps) {
      box.props = props
      useImperativeHandle(props.ref, () => ({
        ...mapbox,
        getMap: () => mapbox,
      }))
      return <div>{props.children}</div>
    },
    Layer: () => null,
    Marker: ({ children }: { children: ReactNode }) => <>{children}</>,
    Source: function Source({
      children,
      ...props
    }: {
      children?: ReactNode
      id: string
    }) {
      box.sources.set(props.id, props)
      useEffect(() => () => void box.sources.delete(props.id), [props.id])
      return <>{children}</>
    },
  }
})

const map = () => box.props as MapProps
const drawn = (id: string): Position[][] =>
  (
    box.sources.get(id) as
      { data: { features: { geometry: Geometry }[] } } | undefined
  )?.data.features.flatMap(({ geometry }) =>
    geometry.type === "LineString"
      ? [geometry.coordinates]
      : geometry.coordinates
  ) ?? []

const clickMap = (lng: number, lat: number, id: string | null = null) =>
  act(() =>
    map().onClick({
      features: id ? [{ properties: { id } }] : [],
      point: project([lng, lat]),
      lngLat: { lng, lat },
      originalEvent: { metaKey: false, ctrlKey: false, shiftKey: false },
    })
  )

// ---- The network: three sections that meet, invented ----

const geometryClaim = (n: number, year: string, version = 1): Claim => ({
  id: `line-${n}-v${version}`,
  attribute: "Geometry",
  value: "traced",
  citations: [
    {
      source: `${year} edition`,
      role: "map_shows",
      sourceKind: "map_sheet",
      asOf: year,
      identifier: `scan-${year}.tif`,
    },
  ],
  proposals: [],
})
const line = (...coordinates: Position[]): Geometry => ({
  type: "LineString",
  coordinates,
})
/** The line edited: s-1, with s-2 joined at its last point. */
const EDITED = line([1, 10], [2, 10], [4, 10])
const JOINED = line([4, 10], [5, 11])
/** Joined at the same place, and traced from another map. */
const OTHER_MAP = line([4, 10], [5, 9])

function network(
  lines: Partial<Record<"s-1" | "s-2" | "s-3", Geometry>> = {},
  version = 1
): Network {
  const base = testNetwork()
  const set: Record<string, { geometry: Geometry; claim: Claim }> = {
    "s-1": {
      geometry: lines["s-1"] ?? EDITED,
      claim: geometryClaim(1, "1937", version),
    },
    "s-2": {
      geometry: lines["s-2"] ?? JOINED,
      claim: geometryClaim(2, "1937", version),
    },
    "s-3": {
      geometry: lines["s-3"] ?? OTHER_MAP,
      claim: geometryClaim(3, "1931", version),
    },
  }
  return {
    ...base,
    sections: base.sections.map((s) =>
      s.id in set
        ? withClaims(
            {
              ...s,
              geometry: set[s.id].geometry,
              lineClaimId: set[s.id].claim.id,
            },
            [...(s.claims ?? []), set[s.id].claim]
          )
        : s
    ),
  }
}

const SCAN: MapScan = {
  tiles: "/scans/invented/{z}/{x}/{y}.png",
  bounds: [0, 8, 6, 12],
  minzoom: 3,
  maxzoom: 7,
}

// ---- The screen ----

/** What the server holds when it is read again. */
let held: Network
/** The next read of it fails. */
let unread = false

function Provider({
  source,
  children,
}: {
  source: "fixture" | "store"
  children: ReactNode
}) {
  const [shown, setShown] = useState(() => Promise.resolve(held))
  return (
    <StudioDataProvider
      network={shown}
      source={source}
      reload={async () => {
        setShown(Promise.resolve(held))
        return true
      }}
      readAgain={async () => {
        if (unread) {
          unread = false
          return null
        }
        setShown(Promise.resolve(held))
        return held
      }}
    >
      {children}
    </StudioDataProvider>
  )
}

function Details() {
  const { sectionById } = useStudioData()
  const section = sectionById.get("s-1")
  const tab = useStudio((s) => s.rightTab)
  if (!section) return null
  return tab === "history" ? (
    <HistoryPanel of={{ kind: "section", id: "s-1" }} head={null} />
  ) : (
    <SectionDetails section={section} />
  )
}

async function show(source: "fixture" | "store" = "fixture") {
  await act(async () => {
    render(
      <Suspense fallback="Loading">
        <TooltipProvider>
          <RegionsContext value={everyRegion({ right: true })}>
            <Provider source={source}>
              <StudioMap token="pk.test" />
              <Details />
            </Provider>
          </RegionsContext>
          <Toaster />
        </TooltipProvider>
      </Suspense>
    )
  })
}

const button = (name: string | RegExp) => screen.getByRole("button", { name })
const press = async (name: string | RegExp) => {
  await userEvent.click(button(name))
}

/** Studio with s-1 selected and its edit open. */
async function edit(source: "fixture" | "store" = "fixture") {
  await show(source)
  act(() => void useStudio.getState().selectSection("s-1"))
  await userEvent.click(
    await screen.findByRole("button", { name: "Edit geometry" })
  )
  await screen.findByRole("toolbar", { name: "Edit geometry" })
}

const pointer = (lng: number, lat: number) => {
  const { x, y } = project([lng, lat])
  return { button: 0, clientX: x, clientY: y }
}
const pickUp = (name: string, from: Position) =>
  fireEvent.pointerDown(button(name), pointer(from[0], from[1]))
const moveTo = (to: Position) =>
  fireEvent.pointerMove(window, pointer(to[0], to[1]))
const letGo = () => fireEvent.pointerUp(window)
const drag = (name: string, from: Position, to: Position) => {
  pickUp(name, from)
  moveTo(to)
  letGo()
}
/** Moves the middle point: nothing is joined there. */
const moveMiddle = (to: Position = [2, 10.5]) =>
  drag("Point 2 of 3", [2, 10], to)
/** Moves the end two others are joined to. */
const moveEnd = () => drag("Point 3 of 3", [4, 10], [4, 10.5])

const editing = () => screen.queryByRole("toolbar", { name: "Edit geometry" })
const said = (words: string | RegExp) => screen.findByText(words)

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  )
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addEventListener() {},
    removeEventListener() {},
  }))
  localStorage.clear()
  held = network()
  unread = false
  box.sources.clear()
  mapbox.fitBounds.mockClear()
  vi.mocked(loadScans).mockResolvedValue(new Map([["scan-1937.tif", SCAN]]))
  useStudio.setState(useStudio.getInitialState(), true)
  useCamera.setState({ zoom: ZOOM, center: [2, 10] })
  useGeometrySession.setState(useGeometrySession.getInitialState(), true)
})
afterEach(() => vi.unstubAllGlobals())

describe("starting", () => {
  it("offers Edit geometry for one section whose map can be shown", async () => {
    await show()
    act(() => void useStudio.getState().selectSection("s-1"))
    expect(
      await screen.findByRole("button", { name: "Edit geometry" })
    ).toBeVisible()
    await press("Selection menu")
    expect(
      await screen.findByRole("menuitem", { name: "Edit geometry" })
    ).toBeVisible()
  })

  it("does not offer it for two sections, or one whose map has no scan", async () => {
    await show()
    act(() => void useStudio.getState().select(["s-1", "s-2"]))
    await act(async () => {})
    expect(screen.queryByRole("button", { name: "Edit geometry" })).toBeNull()
    act(() => void useStudio.getState().selectSection("s-3"))
    await act(async () => {})
    expect(screen.queryByRole("button", { name: "Edit geometry" })).toBeNull()
  })

  it("lays the map under the line, names its edition and moves to the section", async () => {
    await edit()
    expect(box.sources.get("edit-scan")).toMatchObject({
      tiles: [`${window.location.origin}/scans/invented/{z}/{x}/{y}.png`],
      bounds: SCAN.bounds,
    })
    expect(screen.getByText("1937 edition", { selector: "span" })).toBeVisible()
    expect(mapbox.fitBounds).toHaveBeenLastCalledWith(
      [
        [1, 10],
        [4, 10],
      ],
      expect.anything(),
      { quiet: true }
    )
    for (const name of ["Undo", "Redo", "Save"])
      expect(button(name)).toBeDisabled()
    expect(button("Cancel")).toBeEnabled()
    expect(screen.queryByRole("group", { name: "Selection" })).toBeNull()
  })

  it("starts from the selection bar's menu too", async () => {
    await show()
    act(() => void useStudio.getState().selectSection("s-1"))
    await screen.findByRole("button", { name: "Edit geometry" })
    await press("Selection menu")
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Edit geometry" })
    )
    expect(
      await screen.findByRole("toolbar", { name: "Edit geometry" })
    ).toBeVisible()
  })
})

describe("moving points", () => {
  it("follows the pointer, keeps the line before in grey, and is one step", async () => {
    await edit()
    pickUp("Point 2 of 3", [2, 10])
    moveTo([2, 10.2])
    moveTo([2, 10.5])
    expect(drawn("edit-line")).toEqual([
      [
        [1, 10],
        [2, 10.5],
        [4, 10],
      ],
    ])
    expect(drawn("edit-before")).toEqual([EDITED.coordinates])
    letGo()
    expect(button("Save")).toBeEnabled()
    await press("Undo")
    expect(drawn("edit-line")).toEqual([EDITED.coordinates])
    expect(drawn("edit-before")).toEqual([])
    expect(button("Save")).toBeDisabled()
    expect(button("Undo")).toBeDisabled()
    await press("Redo")
    expect(drawn("edit-line")[0][1]).toEqual([2, 10.5])
  })

  it("shows the points and the length in Details as they change", async () => {
    await edit()
    const length = () =>
      screen.getByText("Length").parentElement?.textContent ?? ""
    const before = length()
    expect(screen.getByText("3 points, traced")).toBeVisible()
    drag("Add a point between 2 and 3", [3, 10], [3, 11])
    expect(screen.getByText("4 points, traced")).toBeVisible()
    expect(length()).not.toBe(before)
  })

  it("moves what is joined at the point, and says what stays", async () => {
    await edit()
    pickUp("Point 3 of 3", [4, 10])
    moveTo([4, 10.5])
    expect(
      screen.getByText(
        "1 joined section moves too; 1 stays, traced from another map"
      )
    ).toBeVisible()
    expect(drawn("edit-joined")).toEqual([
      [
        [4, 10.5],
        [5, 11],
      ],
    ])
    letGo()
    expect(button("Point 3 of 3")).toHaveFocus()
  })

  it("snaps a dragged end to an end close by", async () => {
    await edit()
    // s-4 begins at 5, 5; the first point is dragged to within 8 pixels.
    drag("Point 1 of 3", [1, 10], [5.03, 5.03])
    expect(drawn("edit-line")[0][0]).toEqual([5, 5])
  })

  it("works from the keyboard: arrows move, Enter adds, Delete removes", async () => {
    await edit()
    const user = userEvent.setup()
    act(() => button("Point 2 of 3").focus())
    await user.keyboard("{ArrowUp}{ArrowUp}{Shift>}{ArrowRight}{/Shift}")
    expect(drawn("edit-line")[0][1][0]).toBeCloseTo(2.1)
    expect(drawn("edit-line")[0][1][1]).toBeCloseTo(10.02)
    // Presses close together are one step.
    await press("Undo")
    expect(drawn("edit-line")).toEqual([EDITED.coordinates])

    act(() => button("Add a point between 1 and 2").focus())
    await user.keyboard("{Enter}")
    expect(button("Point 2 of 4")).toHaveFocus()
    await user.keyboard("{Delete}")
    expect(button("Point 1 of 3")).toHaveFocus()
    expect(drawn("edit-line")).toEqual([EDITED.coordinates])
  })

  it("says why a point another section joins cannot be removed", async () => {
    await edit()
    fireEvent.keyDown(button("Point 3 of 3"), { key: "Delete" })
    expect(
      screen.getByText("Another section joins here, so this point stays")
    ).toBeVisible()
    expect(button("Point 3 of 3")).toBeInTheDocument()
  })

  it("takes back and redoes with the keys, except while typing", async () => {
    await edit()
    moveMiddle()
    const field = document.createElement("input")
    document.body.append(field)
    fireEvent.keyDown(field, { key: "z", ctrlKey: true })
    field.remove()
    expect(drawn("edit-line")[0][1]).toEqual([2, 10.5])
    fireEvent.keyDown(window, { key: "z", ctrlKey: true })
    expect(drawn("edit-line")[0][1]).toEqual([2, 10])
    fireEvent.keyDown(window, { key: "Z", metaKey: true, shiftKey: true })
    expect(drawn("edit-line")[0][1]).toEqual([2, 10.5])
  })

  it("does not move the map when a dot is dragged", async () => {
    await edit()
    const event = {
      originalEvent: { target: button("Point 2 of 3"), button: 0 },
      preventDefault: vi.fn(),
    }
    act(() => map().onMouseDown(event))
    expect(event.preventDefault).toHaveBeenCalled()
  })
})

describe("a fact in Details, meanwhile", () => {
  it("is saved at once, and leaves the points and their steps", async () => {
    await edit()
    moveMiddle()
    await press(/^Diameter:/)
    const field = screen.getByRole("spinbutton", { name: "Diameter" })
    await userEvent.clear(field)
    await userEvent.type(field, "14{Enter}")
    expect(
      await screen.findByRole("button", { name: /^Diameter: 14/ })
    ).toBeVisible()
    expect(editing()).toBeVisible()
    expect(drawn("edit-line")[0][1]).toEqual([2, 10.5])
    await userEvent.click(
      within(editing()!).getByRole("button", { name: "Undo" })
    )
    expect(drawn("edit-line")).toEqual([EDITED.coordinates])
  })
})

describe("leaving", () => {
  it("closes with no message when nothing changed", async () => {
    await edit()
    await press("Cancel")
    expect(editing()).toBeNull()
    expect(screen.queryByText("Geometry not changed")).toBeNull()
    expect(drawn("edit-line")).toEqual([])
  })

  it("puts the line back on Esc, and Undo opens the edit with the points", async () => {
    await edit()
    moveMiddle()
    moveEnd()
    fireEvent.keyDown(document.body, { key: "Escape" })
    expect(editing()).toBeNull()
    await said("Geometry not changed")
    await press("Undo")
    expect(editing()).toBeVisible()
    expect(drawn("edit-line")).toEqual([
      [
        [1, 10],
        [2, 10.5],
        [4, 10.5],
      ],
    ])
    expect(useStudio.getState().geometryEditOf).toBe("s-1")
  })

  it("puts the other modes away when Undo opens the edit again", async () => {
    await edit()
    moveMiddle()
    await press("Cancel")
    await said("Geometry not changed")
    act(() => {
      useStudio.getState().setTool("lasso")
      useStudio.getState().setAgentPicking(true)
    })
    await press("Undo")
    expect(editing()).toBeVisible()
    expect(useStudio.getState()).toMatchObject({
      tool: "select",
      agentPicking: false,
    })
  })

  it("drops only the drag when Esc is pressed during one", async () => {
    await edit()
    pickUp("Point 2 of 3", [2, 10])
    moveTo([2, 11])
    fireEvent.keyDown(document.body, { key: "Escape" })
    letGo()
    expect(editing()).toBeVisible()
    expect(drawn("edit-line")).toEqual([EDITED.coordinates])
  })

  it.each([
    ["another line", () => clickMap(5, 5, "s-4")],
    ["the bare map", () => clickMap(1, 3)],
    [
      "something that selects elsewhere",
      () => act(() => void useStudio.getState().select(["s-4"])),
    ],
  ])("stays open on a click on %s, and says how to leave", async (_, go) => {
    await edit()
    moveMiddle()
    go()
    expect(screen.getByText("Save or cancel first")).toBeVisible()
    expect([...useStudio.getState().selection]).toEqual(["s-1"])
    expect(drawn("edit-line")[0][1]).toEqual([2, 10.5])
  })

  it("asks before the page is left, only with moved points", async () => {
    await edit()
    const leave = () => {
      const event = new Event("beforeunload", { cancelable: true })
      window.dispatchEvent(event)
      return event.defaultPrevented
    }
    expect(leave()).toBe(false)
    moveMiddle()
    expect(leave()).toBe(true)
  })

  it("picks no tool with V or L while editing", async () => {
    await edit()
    fireEvent.keyDown(document.body, { key: "l" })
    expect(useStudio.getState().tool).toBe("select")
  })
})

describe("a map that cannot be shown", () => {
  it("keeps Save off until it is tried again", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    await edit()
    moveMiddle()
    act(() => map().onError({ error: new Error("502"), sourceId: "edit-scan" }))
    await said("The 1937 map couldn't be shown.")
    expect(button("Save")).toBeDisabled()
    await press("Try again")
    expect(button("Save")).toBeEnabled()
  })

  it("tries again when its message is closed, so Save is never off for good", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    await edit()
    moveMiddle()
    act(() => map().onError({ error: new Error("502"), sourceId: "edit-scan" }))
    await said("The 1937 map couldn't be shown.")
    const [message] = await screen.findAllByRole("listitem")
    await userEvent.click(
      within(message).getByRole("button", { name: "Close toast" })
    )
    await waitFor(() => expect(button("Save")).toBeEnabled())
  })
})

describe("saving", () => {
  interface Sent {
    corrections: {
      claim: string
      replacement: { value_geom: Geometry }
      external_key: { key: string }
    }[]
  }
  const sent: Sent[] = []
  /** What the server answers each bundle with, in order; then 200. */
  let answers: (() => Promise<Response>)[]
  const ok = () => Promise.resolve(Response.json({ ids: {} }))
  const refused = () =>
    Promise.resolve(
      Response.json({ detail: "claim is not accepted" }, { status: 409 })
    )
  const lost = () => Promise.reject(new TypeError("network"))

  beforeEach(() => {
    sent.length = 0
    answers = []
    vi.stubGlobal(
      "fetch",
      vi.fn((_: string, init: RequestInit) => {
        sent.push(JSON.parse(String(init.body)))
        return (answers.shift() ?? ok)()
      })
    )
  })
  const claims = (n: number) => sent[n].corrections.map((c) => c.claim)
  const lines = (n: number) =>
    sent[n].corrections.map((c) => c.replacement.value_geom)

  it("writes every moved section in one change, and shows it saved", async () => {
    await edit("store")
    moveEnd()
    held = network(
      {
        "s-1": line([1, 10], [2, 10], [4, 10.5]),
        "s-2": line([4, 10.5], [5, 11]),
      },
      2
    )
    await press("Save")
    await said("Geometry replaced")
    expect(sent).toHaveLength(1)
    expect(claims(0)).toEqual(["line-1-v1", "line-2-v1"])
    expect(lines(0)).toEqual([
      line([1, 10], [2, 10], [4, 10.5]),
      line([4, 10.5], [5, 11]),
    ])
    expect(editing()).toBeNull()
    expect(box.sources.has("edit-scan")).toBe(false)
  })

  it("does not write a section put back where it was", async () => {
    await edit("store")
    moveMiddle()
    moveEnd()
    drag("Point 3 of 3", [4, 10.5], [4, 10])
    await press("Save")
    await said("Geometry replaced")
    expect(claims(0)).toEqual(["line-1-v1"])
  })

  it("does nothing else while it saves", async () => {
    await edit("store")
    moveMiddle()
    let answer: (r: Response) => void = () => {}
    answers = [() => new Promise((resolve) => (answer = resolve))]
    await press("Save")
    for (const name of ["Undo", "Cancel", "Saving"])
      expect(button(name)).toBeDisabled()
    fireEvent.keyDown(document.body, { key: "Escape" })
    fireEvent.keyDown(window, { key: "z", ctrlKey: true })
    moveMiddle([2, 12])
    expect(editing()).toBeVisible()
    expect(drawn("edit-line")[0][1]).toEqual([2, 10.5])
    await act(async () => answer(Response.json({ ids: {} })))
    await waitFor(() => expect(editing()).toBeNull())
  })

  it("shows someone else's line in grey when they were first, and then replaces it", async () => {
    await edit("store")
    moveMiddle()
    const theirs = line([1, 10], [2, 9], [4, 10])
    held = network({ "s-1": theirs }, 2)
    answers = [refused]
    await press("Save")
    await said("Couldn't save. Someone else changed it.")
    // Only Save replaces theirs: no Try again that would do it unsaid.
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull()
    expect(editing()).toBeVisible()
    expect(drawn("edit-line")[0][1]).toEqual([2, 10.5])
    expect(drawn("edit-before")).toEqual([theirs.coordinates])
    await press("Save")
    await said("Geometry replaced")
    expect(claims(1)).toEqual(["line-1-v2"])
  })

  it("sends a save that got no answer again as it was, then what moved since", async () => {
    await edit("store")
    moveMiddle()
    answers = [lost]
    await press("Save")
    await said("No answer. It may not be saved.")
    // It had been made: the line on the server is the first one sent.
    held = network({ "s-1": line([1, 10], [2, 10.5], [4, 10]) }, 2)
    drag("Point 2 of 3", [2, 10.5], [2, 11])
    await press("Save")
    await said("Geometry replaced")
    expect(sent).toHaveLength(3)
    expect(sent[1]).toEqual(sent[0])
    expect(claims(2)).toEqual(["line-1-v2"])
    expect(lines(2)[0].coordinates[1]).toEqual([2, 11])
    expect(sent[2].corrections[0].external_key.key).not.toBe(
      sent[0].corrections[0].external_key.key
    )
  })

  it("puts back a lost save that was undone meanwhile", async () => {
    await edit("store")
    moveMiddle()
    answers = [lost]
    await press("Save")
    await said("No answer. It may not be saved.")
    held = network({ "s-1": line([1, 10], [2, 10.5], [4, 10]) }, 2)
    await press("Undo")
    await press("Save")
    await said("Geometry replaced")
    expect(lines(2)).toEqual([EDITED])
  })

  it("keeps every point when the save is not allowed", async () => {
    await edit("store")
    moveMiddle()
    answers = [
      () => Promise.resolve(Response.json({ detail: "" }, { status: 403 })),
    ]
    await press("Save")
    await said("Couldn't save. Nothing was changed.")
    expect(
      screen.getByText(
        "You are not allowed to make this change. Your points are still here."
      )
    ).toBeVisible()
    expect(drawn("edit-line")[0][1]).toEqual([2, 10.5])
    expect(button("Save")).toBeEnabled()
  })

  it("replaces the line that was shown, not a newer one its details hold", async () => {
    // The list was read, then a colleague moved the line, then its details.
    held = network()
    held = {
      ...held,
      sections: held.sections.map((s) =>
        s.id === "s-1"
          ? withClaims(s, [
              ...(s.claims ?? []).filter((c) => c.attribute !== "Geometry"),
              geometryClaim(1, "1937", 2),
            ])
          : s
      ),
    }
    await edit("store")
    moveMiddle()
    const theirs = line([1, 10], [2, 9], [4, 10])
    held = network({ "s-1": theirs }, 2)
    answers = [refused]
    await press("Save")
    await said("Couldn't save. Someone else changed it.")
    expect(claims(0)).toEqual(["line-1-v1"])
    expect(drawn("edit-before")).toEqual([theirs.coordinates])
  })

  it("shows a line someone put in place of a save that got no answer", async () => {
    await edit("store")
    moveMiddle()
    answers = [lost]
    await press("Save")
    await said("No answer. It may not be saved.")
    const theirs = line([1, 10], [2, 9], [4, 10])
    held = network({ "s-1": theirs }, 3)
    await press("Save")
    await said("Couldn't save. Someone else changed it.")
    // The lost one was sent again, and nothing after it.
    expect(sent).toHaveLength(2)
    expect(drawn("edit-before")).toEqual([theirs.coordinates])
    await press("Save")
    await said("Geometry replaced")
    expect(claims(2)).toEqual(["line-1-v3"])
  })

  it("takes a joined section along when someone else moved the shared end", async () => {
    await edit("store")
    moveMiddle()
    const theirs = {
      "s-1": line([1, 10], [2, 10], [4, 11]),
      "s-2": line([4, 11], [5, 11]),
    }
    held = network(theirs, 2)
    answers = [refused]
    await press("Save")
    await said("Couldn't save. Someone else changed it.")
    expect(drawn("edit-before")).toEqual([
      theirs["s-1"].coordinates,
      theirs["s-2"].coordinates,
    ])
    await press("Save")
    await said("Geometry replaced")
    expect(claims(1)).toEqual(["line-1-v2", "line-2-v2"])
    expect(lines(1)[1]).toEqual(JOINED)
  })

  it("leaves a joined section alone when someone else moved only its other end", async () => {
    await edit("store")
    moveMiddle()
    held = network(
      {
        "s-1": line([1, 10], [2, 9], [4, 10]),
        "s-2": line([4, 10], [5, 12]),
      },
      2
    )
    answers = [refused]
    await press("Save")
    await said("Couldn't save. Someone else changed it.")
    await press("Save")
    await said("Geometry replaced")
    expect(claims(1)).toEqual(["line-1-v2"])
  })

  it("sends nothing until someone else's line can be read", async () => {
    await edit("store")
    moveMiddle()
    held = network({ "s-1": line([1, 10], [2, 9], [4, 10]) }, 2)
    unread = true
    answers = [refused]
    await press("Save")
    await said("Their line could not be read. Your points are still here.")
    await press("Save")
    await said("The grey line is theirs. Save replaces it.")
    expect(sent).toHaveLength(1)
    await press("Save")
    await said("Geometry replaced")
    expect(claims(1)).toEqual(["line-1-v2"])
  })

  it("stays open when a save sent again cannot be read back", async () => {
    await edit("store")
    moveMiddle()
    answers = [lost]
    await press("Save")
    await said("No answer. It may not be saved.")
    held = network({ "s-1": line([1, 10], [2, 10.5], [4, 10]) }, 2)
    unread = true
    await press("Save")
    await said("Your points are still here.")
    expect(editing()).toBeVisible()
    await press("Save")
    await said("Geometry replaced")
    // The same save each time, and nothing was left to add to it.
    expect(sent).toHaveLength(3)
    expect(sent[2]).toEqual(sent[0])
  })

  it("does not say nothing changed on Cancel after a save with no answer", async () => {
    await edit("store")
    moveMiddle()
    answers = [lost]
    await press("Save")
    await said("No answer. It may not be saved.")
    held = network({ "s-1": line([1, 10], [2, 10.5], [4, 10]) }, 2)
    await press("Cancel")
    await said("Edit closed. The last save may have been made.")
    expect(screen.queryByText("Geometry not changed")).toBeNull()
    // The map shows what is true.
    await waitFor(() =>
      expect(drawn("selected")).toEqual([
        [
          [1, 10],
          [2, 10.5],
          [4, 10],
        ],
      ])
    )
  })

  const notAllowed = () =>
    Promise.resolve(Response.json({ detail: "" }, { status: 403 }))

  it("does not say nothing changed when a save sent again is refused", async () => {
    await edit("store")
    moveMiddle()
    answers = [lost, notAllowed, ok]
    await press("Save")
    await said("No answer. It may not be saved.")
    await press("Save")
    await said("Couldn't save. The save before it may have been made.")
    // Still the same save, until its answer is in.
    held = network({ "s-1": line([1, 10], [2, 10.5], [4, 10]) }, 2)
    await press("Save")
    await said("Geometry replaced")
    expect(sent[2]).toEqual(sent[0])
  })

  it("says which part was saved when only what moved since is refused", async () => {
    await edit("store")
    moveMiddle()
    answers = [lost, ok, notAllowed]
    await press("Save")
    await said("No answer. It may not be saved.")
    held = network({ "s-1": line([1, 10], [2, 10.5], [4, 10]) }, 2)
    await press("Undo")
    await press("Save")
    await said("Couldn't save. Only your earlier save was made.")
    // Put back where it was: that still has to be saved.
    expect(button("Save")).toBeEnabled()
    await press("Cancel")
    await said("Edit closed. Your earlier save is kept.")
  })

  it("changes the sample in memory", async () => {
    await edit()
    moveMiddle()
    await press("Save")
    await said("Geometry replaced")
    expect(sent).toHaveLength(0)
    expect(drawn("selected")).toEqual([
      [
        [1, 10],
        [2, 10.5],
        [4, 10],
      ],
    ])
  })
})

describe("a shape replaced, in History", () => {
  it("draws the earlier line while its entry is pointed at or has the focus", async () => {
    await edit()
    moveMiddle()
    await press("Save")
    await said("Geometry replaced")
    act(() => useStudio.getState().setRightTab("history"))
    const entry = screen.getByText("Replaced traced").closest("li")!
    expect(box.sources.has("earlier-line")).toBe(false)
    fireEvent.pointerEnter(entry)
    expect(drawn("earlier-line")).toEqual([EDITED.coordinates])
    fireEvent.pointerLeave(entry)
    expect(box.sources.has("earlier-line")).toBe(false)
    act(() => entry.focus())
    expect(drawn("earlier-line")).toEqual([EDITED.coordinates])
    // Leaving History takes it off the map.
    act(() => useStudio.getState().setRightTab("details"))
    expect(box.sources.has("earlier-line")).toBe(false)
  })
})
