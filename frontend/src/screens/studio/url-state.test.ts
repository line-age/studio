import { sizeRow } from "@/test/size-row"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { useCamera, useStudio } from "./studio-store"
import {
  DEFAULT_VIEW,
  applyUrl,
  currentView,
  followView,
  fromSearchParams,
  toSearchParams,
  type UrlView,
} from "./url-state"

const full: UrlView = {
  status: "in-progress",
  needsDecision: true,
  query: "alder gas",
  companies: ["Alder Gas Co.", "Birch & Sons"],
  builtFrom: 1925,
  builtTo: 1940,
  addedFrom: "2026-10-01",
  addedTo: "2026-10-31",
  unknownIn: ["Owner", "Build date"],
  firstSeenEditions: ["ed-1929", "ed-1937"],
  lengthFrom: 5,
  lengthTo: 50,
  proposedEnd: ["end", "cut"],
  tracers: ["agent-0001", "agent-0002"],
  changedOnly: true,
  states: ["Georgia", "South Carolina"],
  followMap: false,
  camera: { lng: -97.305, lat: 36.412, zoom: 6.37 },
  section: "s-2",
  scope: "all",
  pipeline: null,
  network: "electric",
  chosen: { kind: "pipeline", id: "p-alder" },
  rows: [
    {
      fact: "owner",
      comparison: "any-of",
      // A comma and a bar inside a value are kept.
      values: ["Alder, Gas Co.", "Birch | Sons"],
      low: null,
      high: null,
      inAnyGroup: true,
      from: "person",
    },
    {
      fact: "length",
      comparison: "at-least",
      values: [],
      low: 100,
      high: null,
      inAnyGroup: false,
      from: "person",
    },
  ],
  group: "first_seen",
  sort: { fact: "diameter", desc: true },
  table: false,
}

const parse = (search: string) => fromSearchParams(new URLSearchParams(search))

beforeEach(() => {
  window.history.replaceState(null, "", "/")
  useStudio.setState(useStudio.getInitialState(), true)
  useCamera.setState(useCamera.getInitialState(), true)
})

afterEach(() => vi.useRealTimers())

describe("the view in the URL", () => {
  it("leaves the URL bare for the view the screen opens on", () => {
    expect(toSearchParams(DEFAULT_VIEW).toString()).toBe("")
    expect(parse("")).toEqual(DEFAULT_VIEW)
  })

  it("carries every field there and back", () => {
    const params = toSearchParams(full)
    expect(fromSearchParams(new URLSearchParams(params.toString()))).toEqual(
      full
    )
    expect([...params.keys()].every((key) => key.length <= 3)).toBe(true)
  })

  it("names the pipeline selected as a whole, in place of a section", () => {
    const view = { ...DEFAULT_VIEW, pipeline: "p-1" }
    expect(toSearchParams(view).toString()).toBe("p=p-1")
    expect(parse("p=p-1")).toEqual(view)
  })

  it("reads an older link's switch past: its Unplaced is the left list's", () => {
    expect(parse("sc=unplaced")).toEqual({
      ...DEFAULT_VIEW,
      chosen: { kind: "unplaced" },
    })
    expect(parse("sc=pipelines&p=p-1")).toEqual({
      ...DEFAULT_VIEW,
      pipeline: "p-1",
    })
    expect(parse("sc=unplaced&c=p-1").chosen).toEqual({
      kind: "pipeline",
      id: "p-1",
    })
  })

  it("opens an older link on All, without what the screen no longer has", () => {
    // The grouping, the Pipeline filter, the First seen range and the
    // edition in force are read past, never an error.
    expect(parse("l=sections&pm=proposed&f=1929-1931&e=ed-1937")).toEqual(
      DEFAULT_VIEW
    )
    expect(parse("l=pipelines&s=done")).toEqual({
      ...DEFAULT_VIEW,
      status: "done",
    })
    // None of it is written again.
    expect(toSearchParams(parse("l=sections&e=ed-1937")).toString()).toBe("")
  })

  it("carries the section filters, and drops a kind of end it does not know", () => {
    expect(toSearchParams({ ...DEFAULT_VIEW, lengthFrom: 5 }).toString()).toBe(
      "len=5-"
    )
    expect(parse("len=-500&pe=cut&pe=sideways&fe=ed-1931")).toEqual({
      ...DEFAULT_VIEW,
      lengthTo: 500,
      proposedEnd: ["cut"],
      firstSeenEditions: ["ed-1931"],
    })
    expect(parse("len=long-short")).toEqual(DEFAULT_VIEW)
    // A tracer goes by store's id; nothing in a link is a person's name.
    expect(
      toSearchParams({ ...DEFAULT_VIEW, tracers: ["agent-0001"] }).toString()
    ).toBe("tb=agent-0001")
  })

  it("carries a range that is open at one end", () => {
    const view = { ...DEFAULT_VIEW, builtFrom: 1930, addedTo: "2026-10-31" }
    expect(parse(toSearchParams(view).toString())).toEqual(view)
  })

  it("carries a row that keeps Unknown values, and reads an older six-part row", () => {
    const length = full.rows[1]
    const view = { ...DEFAULT_VIEW, rows: [{ ...length, keepsUnknown: true }] }
    const params = toSearchParams(view)
    expect(params.get("r")).toBe("length,at-least,,100,,,u")
    expect(parse(params.toString())).toEqual(view)
    expect(parse("r=length,at-least,,100,,").rows).toEqual([length])
  })

  it("drops what it cannot read and keeps the rest", () => {
    expect(
      parse("s=finished&b=abc-19&a=yesterday~&m=900,2&v=maybe&n=yes&q=owner")
    ).toEqual({ ...DEFAULT_VIEW, query: "owner" })
    expect(parse("m=-97.3,36.4,6&s=done").camera).toEqual({
      lng: -97.3,
      lat: 36.4,
      zoom: 6,
    })
  })

  it("puts a link's view into the screen, and reads it back", () => {
    const linked = applyUrl(`?${toSearchParams(full)}`)
    expect(linked.section).toBe("s-2")
    const s = useStudio.getState()
    expect(s.status).toBe("in-progress")
    expect(s.onlyInView).toBe(false)
    expect(s.companies).toEqual(full.companies)
    expect(useCamera.getState().zoom).toBe(6.37)
    // The section is opened later, once the data says it exists.
    expect(s.selection.size).toBe(0)
    expect(currentView()).toEqual({ ...full, section: null })
  })

  it("names the section selected, not one the Agent only opened to read", () => {
    useStudio.getState().selectSection("s-1")
    useStudio.getState().selectAttribute("s-2", "Owner", true)
    expect(currentView().section).toBe("s-1")
  })

  it("follows the view without adding steps to the history", () => {
    vi.useFakeTimers()
    const steps = window.history.length
    const stop = followView()

    useStudio.getState().setStatus("done")
    expect(window.location.search).toBe("?s=done")
    useStudio.getState().toggleCompany("Alder Gas Co.")
    expect(window.location.search).toBe("?s=done&co=Alder+Gas+Co.")
    useStudio.getState().selectSection("s-1")
    expect(window.location.search).toContain("sel=s-1")
    // Several sections are not carried.
    useStudio.getState().select(["s-1", "s-2"])
    expect(window.location.search).not.toContain("sel=")

    // The map's place is written once it rests, not on every frame.
    useCamera.getState().setCamera(7, [-97, 36])
    expect(window.location.search).not.toContain("m=")
    vi.advanceTimersByTime(400)
    expect(window.location.search).toContain("m=-97%2C36%2C7")

    expect(window.history.length).toBe(steps)
    stop()
    useStudio.getState().setStatus("all")
    expect(window.location.search).toContain("s=done")
  })
})

describe("the list follows the map only when asked (2026-11-23)", () => {
  it("opens with the whole network listed; v=1 follows the map; an older v=0 link lists it all", () => {
    expect(parse("").followMap).toBe(false)
    expect(parse("v=1").followMap).toBe(true)
    expect(parse("v=0").followMap).toBe(false)
    expect(
      toSearchParams({ ...DEFAULT_VIEW, followMap: true }).toString()
    ).toBe("v=1")
    expect(useStudio.getInitialState().onlyInView).toBe(false)
  })
})

describe("the network in the URL", () => {
  it("is written only when it is not the one the screen opens on", () => {
    expect(toSearchParams({ ...DEFAULT_VIEW, network: "gas" }).toString()).toBe(
      ""
    )
    expect(
      toSearchParams({ ...DEFAULT_VIEW, network: "electric" }).toString()
    ).toBe("net=electric")
  })

  it("opens an older link's sizes as one size row, before the link's own rows", () => {
    expect(parse("?d=8+in&d=16+in&d=8+in").rows).toEqual([
      sizeRow("8 in", "16 in"),
    ])
    expect(parse("?d=").rows).toEqual([])
  })

  it("reads an older link's size as the network's own quantity", () => {
    const road = parse("?net=road&d=4+m&g=size&o=-size&r=size,at-least,,2,,")
    expect(road.rows.map((r) => r.fact)).toEqual(["gauge", "gauge"])
    expect([road.group, road.sort]).toEqual([
      "gauge",
      { fact: "gauge", desc: true },
    ])
    expect(parse("?net=electric&o=size").sort?.fact).toBe("voltage")
    expect(parse("?o=owner").sort?.fact).toBe("owner")
  })

  it("reads one of store's networks, and drops anything else", () => {
    expect(parse("?net=electric").network).toBe("electric")
    expect(parse("?net=steam").network).toBeNull()
    expect(parse("?net=").network).toBeNull()
  })

  it("follows a switch: the new network, and nothing of the old view", () => {
    const stop = followView()
    useStudio.getState().setRows([sizeRow("12 in")])
    expect(window.location.search).toContain("r=diameter")
    useStudio.getState().resetForNetwork("electric")
    expect(window.location.search).toBe("?net=electric")
    expect(currentView().network).toBe("electric")
    stop()
  })
})
