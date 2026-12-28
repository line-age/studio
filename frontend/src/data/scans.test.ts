import { existsSync, readFileSync } from "node:fs"
import { resolve } from "node:path"

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { MapScan } from "./scans"

const entry = {
  identifier: "invented-scan-1953.tif",
  tiles: "/scans/invented-1953/{z}/{x}/{y}.webp",
  bounds: [-98.7, 35.6, -95.6, 37],
  minzoom: 3,
  maxzoom: 7,
}
const index = { version: 1, scans: [entry] }

/** What is read once a page, as a page just opened has it. */
let loadScans: () => Promise<ReadonlyMap<string, MapScan>>

beforeEach(async () => {
  vi.resetModules()
  const scans = await import("./scans")
  loadScans = scans.loadScans
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

/** A server that gives these answers in turn; an Error is a dropped connection. */
function serve(...answers: (Response | Error)[]) {
  const asked: string[] = []
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) => {
      asked.push(url)
      const answer = answers.shift()
      return answer instanceof Response
        ? Promise.resolve(answer)
        : Promise.reject(answer ?? new Error("asked once too often"))
    })
  )
  return asked
}

describe("the map scans on store's data", () => {
  beforeEach(() => vi.stubEnv("VITE_DATA_SOURCE", "store"))

  it("are found by the map's identifier, with their tiles, bounds and zooms", async () => {
    const asked = serve(Response.json(index))
    const scans = await loadScans()
    expect(asked).toEqual(["/scans/index.json"])
    expect(scans.get("invented-scan-1953.tif")).toEqual({
      tiles: "/scans/invented-1953/{z}/{x}/{y}.webp",
      bounds: [-98.7, 35.6, -95.6, 37],
      minzoom: 3,
      maxzoom: 7,
    })
    expect(scans.get("invented-scan-1931.tif")).toBeUndefined()
  })

  it("are read once, however often they are asked for", async () => {
    const asked = serve(Response.json(index))
    const [first, second] = await Promise.all([loadScans(), loadScans()])
    expect(second).toBe(first)
    expect(await loadScans()).toBe(first)
    expect(asked).toHaveLength(1)
  })

  it.each([
    ["the app's own page", () => new Response("<!doctype html><title>Studio")],
    ["a 404", () => Response.json(index, { status: 404 })],
    [
      "an index of another version",
      () => Response.json({ ...index, version: 2 }),
    ],
    [
      "an entry with no bounds",
      () =>
        Response.json({
          version: 1,
          scans: [{ ...entry, bounds: undefined }],
        }),
    ],
  ])(
    "are none when the answer is %s, and it is not asked again",
    async (_, answer) => {
      const asked = serve(answer())
      expect((await loadScans()).size).toBe(0)
      expect((await loadScans()).size).toBe(0)
      expect(asked).toHaveLength(1)
    }
  )

  it.each([
    ["the connection drops", () => new TypeError("no connection")],
    [
      "the scans do not answer the gate",
      () => Response.json({ error: "no answer" }, { status: 502 }),
    ],
  ])("are none when %s, and the next call asks again", async (_, failure) => {
    serve(failure(), Response.json(index))
    expect((await loadScans()).size).toBe(0)
    expect((await loadScans()).size).toBe(1)
  })
})

describe("the sample's map scan", () => {
  const file = (path: string) => resolve(__dirname, "../../public", `.${path}`)

  it("is the 1937 map its sections cite, with a tile everywhere its bounds reach", async () => {
    const asked = serve(
      new Response(readFileSync(file("/fixtures/scans/index.json"), "utf8"))
    )
    const scans = await loadScans()
    expect(asked).toEqual(["/fixtures/scans/index.json"])

    const sample = readFileSync(file("/fixtures/sample.json"), "utf8")
    expect(sample).toContain('"identifier": "invented-scan-1937.tif"')
    const scan = scans.get("invented-scan-1937.tif")
    if (!scan) throw new Error("the sample's index has no 1937 scan")

    const [west, south, east, north] = scan.bounds
    const column = (lon: number, z: number) =>
      Math.floor(((lon + 180) / 360) * 2 ** z)
    const row = (lat: number, z: number) =>
      Math.floor(
        (0.5 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / (2 * Math.PI)) *
          2 ** z
      )
    const missing: string[] = []
    for (let z = scan.minzoom; z <= scan.maxzoom; z += 1)
      for (let x = column(west, z); x <= column(east, z); x += 1)
        for (let y = row(north, z); y <= row(south, z); y += 1) {
          const tile = scan.tiles
            .replace("{z}", String(z))
            .replace("{x}", String(x))
            .replace("{y}", String(y))
          if (!existsSync(file(tile))) missing.push(tile)
        }
    expect(missing).toEqual([])
  })
})
