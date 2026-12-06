import { afterEach, describe, expect, it, vi } from "vitest"

import { preloadMap } from "./map-code"

// Each stands for a chunk: its factory runs when the chunk is fetched.
const fetched = vi.hoisted(() => ({ map: vi.fn(), library: vi.fn() }))
vi.mock("./studio-map", () => {
  fetched.map()
  return { StudioMap: () => null }
})
vi.mock("mapbox-gl", () => {
  fetched.library()
  return { default: {} }
})

afterEach(() => {
  vi.unstubAllEnvs()
})

describe("the map's code", () => {
  it("is not fetched ahead when there is no token: no map will be drawn", async () => {
    vi.stubEnv("VITE_MAPBOX_TOKEN", "")
    preloadMap()
    await new Promise((done) => setTimeout(done))
    expect(fetched.map).not.toHaveBeenCalled()
    expect(fetched.library).not.toHaveBeenCalled()
  })

  it("is fetched ahead with a token, the screen's map and the library both", async () => {
    vi.stubEnv("VITE_MAPBOX_TOKEN", "pk.invented")
    preloadMap()
    await vi.waitFor(() => {
      expect(fetched.map).toHaveBeenCalledOnce()
      expect(fetched.library).toHaveBeenCalledOnce()
    })
  })
})
