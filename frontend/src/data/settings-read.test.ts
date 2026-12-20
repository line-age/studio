import { afterEach, describe, expect, it, vi } from "vitest"

import { mapboxToken } from "@/screens/studio/map/map-code"

import { dataSource, loadNetwork, storeNetwork } from "./load-network"

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

function sectionsAsked(): string[] {
  const asked: string[] = []
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) => {
      const { pathname, search } = new URL(url, "http://studio")
      if (pathname === "/store/sections") asked.push(search)
      return Promise.resolve(Response.json([]))
    })
  )
  return asked
}

describe("how Studio reads its settings", () => {
  it.each([
    ["store", "store"],
    ["", "fixture"],
    ["fixture", "fixture"],
    ["anything", "fixture"],
  ] as const)("data source %j reads as %s", (value, expected) => {
    vi.stubEnv("VITE_DATA_SOURCE", value)
    expect(dataSource()).toBe(expected)
  })

  it.each([
    ["", "gas"],
    ["electric", "electric"],
  ])("store network %j reads as %s", (value, expected) => {
    vi.stubEnv("VITE_STORE_NETWORK", value)
    expect(storeNetwork()).toBe(expected)
  })

  it.each([
    ["", null],
    ["pk.public", "pk.public"],
  ])("Mapbox token %j reads as %j", (value, expected) => {
    vi.stubEnv("VITE_MAPBOX_TOKEN", value)
    expect(mapboxToken()).toBe(expected)
  })

  it.each([
    ["-100,30,-90,40", "-100,30,-90,40"],
    [" -100, 30, -90, 40 ", "-100,30,-90,40"],
    ["-100,30,-90", null],
    ["a,b,c,d", null],
    ["", null],
  ])("area %j asks store for bbox %j", async (value, expected) => {
    vi.stubEnv("VITE_DATA_SOURCE", "store")
    vi.stubEnv("VITE_STORE_BBOX", value)
    const asked = sectionsAsked()
    await loadNetwork("gas").catch(() => undefined)
    expect(asked.length).toBeGreaterThan(0)
    for (const search of asked) {
      expect(new URLSearchParams(search).get("bbox")).toBe(expected)
    }
  })

  it.each([
    ["", "/fixtures/sample.json"],
    ["/fixtures/local/mine.json", "/fixtures/local/mine.json"],
  ])("fixture %j is read from %s", async (value, expected) => {
    vi.stubEnv("VITE_DATA_SOURCE", "")
    vi.stubEnv("VITE_FIXTURE_URL", value)
    const asked: string[] = []
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) => {
        asked.push(url)
        return Promise.resolve(Response.json({}))
      })
    )
    await loadNetwork("gas").catch(() => undefined)
    expect(asked).toEqual([expected])
  })
})
