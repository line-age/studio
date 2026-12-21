import { sizeRow } from "@/test/size-row"
import { beforeEach, describe, expect, it } from "vitest"

import { useCamera, useStudio } from "../studio-store"
import {
  applyUrl,
  currentView,
  DEFAULT_VIEW,
  fromSearchParams,
  toSearchParams,
  type UrlView,
} from "../url-state"

/*
 * Freezes the view in the address: each key read, written back and carried
 * there and back, what an older link carried read past, defaults never
 * written, and anything unknown ignored. Expected values are literals seen
 * before the redesign.
 */

const parse = (search: string) => fromSearchParams(new URLSearchParams(search))
const write = (view: Partial<UrlView>) =>
  toSearchParams({ ...DEFAULT_VIEW, ...view }).toString()

beforeEach(() => {
  window.history.replaceState(null, "", "/")
  useStudio.setState(useStudio.getInitialState(), true)
  useCamera.setState(useCamera.getInitialState(), true)
})

/**
 * One row per key: the address, the view it reads as (only what differs
 * from the default) and what writing that view gives back.
 */
const KEYS: [string, Partial<UrlView>, string][] = [
  ["net=electric", { network: "electric" }, "net=electric"],
  ["s=done", { status: "done" }, "s=done"],
  ["s=not-started", { status: "not-started" }, "s=not-started"],
  ["n=1", { needsDecision: true }, "n=1"],
  ["q=calder+valley", { query: "calder valley" }, "q=calder+valley"],
  [
    "co=Harlow+Gas+Co.&co=Brecken+Gas+Co.",
    { companies: ["Harlow Gas Co.", "Brecken Gas Co."] },
    "co=Harlow+Gas+Co.&co=Brecken+Gas+Co.",
  ],
  ["b=1930-1936", { builtFrom: 1930, builtTo: 1936 }, "b=1930-1936"],
  ["b=1930-", { builtFrom: 1930 }, "b=1930-"],
  ["b=-1936", { builtTo: 1936 }, "b=-1936"],
  [
    "a=2026-09-01~2026-10-15",
    { addedFrom: "2026-09-01", addedTo: "2026-10-15" },
    "a=2026-09-01%7E2026-10-15",
  ],
  ["a=~2026-10-15", { addedTo: "2026-10-15" }, "a=%7E2026-10-15"],
  [
    "u=Owner&u=Diameter",
    { unknownIn: ["Owner", "Diameter"] },
    "u=Owner&u=Diameter",
  ],
  [
    "fe=ed-1931&fe=ed-1937",
    { firstSeenEditions: ["ed-1931", "ed-1937"] },
    "fe=ed-1931&fe=ed-1937",
  ],
  ["len=20-40", { lengthFrom: 20, lengthTo: 40 }, "len=20-40"],
  ["len=-20", { lengthTo: 20 }, "len=-20"],
  ["pe=cut&pe=end", { proposedEnd: ["end", "cut"] }, "pe=end&pe=cut"],
  [
    "tb=tracer-1&tb=tracer-2",
    { tracers: ["tracer-1", "tracer-2"] },
    "tb=tracer-1&tb=tracer-2",
  ],
  ["ch=1", { changedOnly: true }, "ch=1"],
  [
    "d=8+in&d=16+in",
    { rows: [sizeRow("8 in", "16 in")] },
    "r=diameter%2Cany-of%2C8%2520in%7C16%2520in%2C%2C%2C",
  ],
  ["st=Oklahoma", { states: ["Oklahoma"] }, "st=Oklahoma"],
  ["v=1", { followMap: true }, "v=1"],
  [
    "m=-97.12345,36.98765,6.789",
    { camera: { lng: -97.12345, lat: 36.98765, zoom: 6.789 } },
    "m=-97.1235%2C36.9877%2C6.79",
  ],
  ["p=p-012", { pipeline: "p-012" }, "p=p-012"],
  ["sel=s-0140", { section: "s-0140" }, "sel=s-0140"],
]

describe("each key in the address", () => {
  it.each(KEYS)("reads %s", (search, view) => {
    expect(parse(search)).toEqual({ ...DEFAULT_VIEW, ...view })
  })

  it.each(KEYS)("writes %s back", (_search, view, written) => {
    expect(write(view)).toBe(written)
  })

  it.each(KEYS)("carries %s there and back", (_search, view, written) => {
    expect(parse(written)).toEqual(
      // The map's place is rounded on the way out.
      view.camera
        ? {
            ...DEFAULT_VIEW,
            camera: { lng: -97.1235, lat: 36.9877, zoom: 6.79 },
          }
        : { ...DEFAULT_VIEW, ...view }
    )
  })
})

describe("what is not written", () => {
  it("writes nothing for the view the screen opens on", () => {
    expect(write({})).toBe("")
  })

  it("writes nothing for the network the screen opens on", () => {
    expect(write({ network: "gas" })).toBe("")
  })

  it("writes nothing for a search of spaces only", () => {
    expect(write({ query: "   " })).toBe("")
  })

  it("names the pipeline and not the section when both are held", () => {
    expect(write({ pipeline: "p-012", section: "s-0140" })).toBe("p=p-012")
  })

  it("writes every field in one fixed order", () => {
    expect(
      write({
        network: "oil",
        status: "in-progress",
        needsDecision: true,
        query: "marsh",
        companies: ["Harlow Gas Co."],
        builtFrom: 1930,
        builtTo: 1931,
        addedFrom: "2026-09-01",
        addedTo: "2026-09-30",
        unknownIn: ["Owner"],
        firstSeenEditions: ["ed-1931"],
        lengthFrom: 1,
        lengthTo: 2,
        proposedEnd: ["cut"],
        tracers: ["tracer-3"],
        changedOnly: true,
        rows: [sizeRow("8 in")],
        states: ["Oklahoma"],
        followMap: true,
        camera: { lng: -97, lat: 36, zoom: 7 },
        section: "s-0903",
      })
    ).toBe(
      "net=oil&s=in-progress&n=1&q=marsh&co=Harlow+Gas+Co.&b=1930-1931&a=2026-09-01%7E2026-09-30&u=Owner&fe=ed-1931&len=1-2&pe=cut&tb=tracer-3&ch=1&st=Oklahoma&v=1&m=-97%2C36%2C7&sel=s-0903&r=diameter%2Cany-of%2C8%2520in%2C%2C%2C"
    )
  })
})

describe("what an older link carried", () => {
  it.each([
    "l=sections",
    "pm=proposed",
    "f=1929-1931",
    "e=ed-1937",
    "sc=pipelines",
  ])("reads %s past, as the default", (search) => {
    expect(parse(search)).toEqual(DEFAULT_VIEW)
  })

  it("does not write them again", () => {
    expect(
      toSearchParams(
        parse("l=sections&pm=proposed&f=1929-1931&e=ed-1937")
      ).toString()
    ).toBe("")
  })

  it("reads an older link's v=0 as the default", () => {
    expect(parse("v=0").followMap).toBe(false)
  })
})

describe("what cannot be read", () => {
  it("ignores a key the screen does not know", () => {
    expect(parse("zz=1&s=done")).toEqual({ ...DEFAULT_VIEW, status: "done" })
  })

  it.each([
    ["s=finished", "status"],
    ["net=sewer", "network"],
    ["sc=tables", "scope"],
    ["b=19-1936", "builtFrom"],
    ["b=1930", "builtFrom"],
    ["a=2026-13-01~", "addedFrom"],
    ["len=-5-10", "lengthFrom"],
    ["m=200,36,6", "camera"],
    ["m=-97,36", "camera"],
    ["n=yes", "needsDecision"],
    ["pe=whole", "proposedEnd"],
  ])("drops %s and keeps the default", (search, field) => {
    expect(parse(search)[field as keyof UrlView]).toEqual(
      DEFAULT_VIEW[field as keyof UrlView]
    )
  })

  it("keeps a repeated value once and an empty one not at all", () => {
    expect(parse("co=A&co=A&co=&d=&tb=x&tb=x").companies).toEqual(["A"])
    expect(parse("co=A&co=A&co=&d=&tb=x&tb=x").rows).toEqual([])
    expect(parse("co=A&co=A&co=&d=&tb=x&tb=x").tracers).toEqual(["x"])
  })

  it("reads the half of a range that parses", () => {
    expect(parse("b=1930-abc")).toMatchObject({
      builtFrom: 1930,
      builtTo: null,
    })
    expect(parse("len=abc-40")).toMatchObject({
      lengthFrom: null,
      lengthTo: 40,
    })
  })

  it("reads an empty pipeline or section as none", () => {
    expect(parse("p=&sel=")).toEqual(DEFAULT_VIEW)
  })
})

describe("the address and the stores", () => {
  it("puts an address into the stores and reads the same view back", () => {
    const search =
      "s=done&n=1&q=marsh&co=Harlow+Gas+Co.&b=1930-1931&a=2026-09-01~2026-09-30&u=Owner&fe=ed-1931&len=1-2&pe=cut&tb=tracer-3&ch=1&d=8+in&st=Oklahoma&v=1&m=-97,36,7"
    applyUrl(search)
    expect(toSearchParams(currentView()).toString()).toBe(
      "s=done&n=1&q=marsh&co=Harlow+Gas+Co.&b=1930-1931&a=2026-09-01%7E2026-09-30&u=Owner&fe=ed-1931&len=1-2&pe=cut&tb=tracer-3&ch=1&st=Oklahoma&v=1&m=-97%2C36%2C7&r=diameter%2Cany-of%2C8%2520in%2C%2C%2C"
    )
  })

  it("returns the section of an address without selecting it", () => {
    expect(applyUrl("sel=s-0140").section).toBe("s-0140")
    expect(useStudio.getState().selection.size).toBe(0)
    expect(currentView().section).toBeNull()
  })

  it("names one selected section and not several", () => {
    useStudio.getState().select(["s-0140"])
    expect(currentView().section).toBe("s-0140")
    useStudio.getState().select(["s-0140", "s-0141"])
    expect(currentView().section).toBeNull()
  })

  it("names a pipeline selected as a whole", () => {
    useStudio.getState().selectPipeline("p-013", ["s-0146", "s-0147"])
    expect(toSearchParams(currentView()).toString()).toBe("p=p-013")
  })

  it("names another network and not the one the screen opens on", () => {
    applyUrl("net=electric")
    expect(useStudio.getState().networkKey).toBe("electric")
    expect(currentView().network).toBe("electric")
    applyUrl("")
    expect(useStudio.getState().networkKey).toBe("gas")
    expect(currentView().network).toBeNull()
  })

  it("leaves the map where it is for an address with no place", () => {
    applyUrl("")
    expect(useCamera.getState()).toMatchObject({ zoom: null, center: null })
    expect(currentView().camera).toBeNull()
  })
})
