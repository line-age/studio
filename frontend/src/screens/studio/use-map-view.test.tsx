import { act, renderHook, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { useStudio } from "./studio-store"
import { mapViewNow, useMapViewChip, useNameMapView } from "./use-map-view"

/*
 * The place at the map's centre (Mapbox Geocoding reverse, stubbed): named a
 * moment after the map stops, and never an earlier view's once it moves.
 */

vi.mock("./map/map-code", () => ({ mapboxToken: () => "pk.test" }))

const named = (name: string | null) =>
  new Response(
    JSON.stringify({
      features: name ? [{ properties: { name } }] : [],
    }),
    { status: 200 }
  )

beforeEach(() => {
  useStudio.setState(useStudio.getInitialState(), true)
})
afterEach(() => vi.unstubAllGlobals())

describe("naming where the map is", () => {
  it("names the centre, and drops the name at once when the map moves", async () => {
    const fetch = vi.fn().mockResolvedValueOnce(named("Sampleton"))
    vi.stubGlobal("fetch", fetch)
    act(() => useStudio.getState().setView([-97.5, 35.5, -97, 36]))
    const { result } = renderHook(() => {
      useNameMapView()
      return useMapViewChip()
    })
    await waitFor(() => expect(result.current?.value).toBe("Around Sampleton"))
    // Moved: until the new place is named, no name, never the old one.
    fetch.mockReturnValueOnce(new Promise(() => undefined))
    act(() => useStudio.getState().setView([-101.5, 40.5, -101, 41]))
    expect(result.current?.value).toBe("This part of the map")
    expect(mapViewNow(false)).toMatchObject({ place: null })
  })

  it("asks for the state when zoomed out, and for nothing across many states", async () => {
    const fetch = vi.fn().mockResolvedValue(named("Oklahoma"))
    vi.stubGlobal("fetch", fetch)
    act(() => useStudio.getState().setView([-100, 34, -95, 37]))
    const { result } = renderHook(() => {
      useNameMapView()
      return useMapViewChip()
    })
    await waitFor(() => expect(result.current?.value).toBe("Oklahoma"))
    expect(String(fetch.mock.calls[0][0])).toContain("types=region")

    act(() => useStudio.getState().setView([-125, 25, -67, 49]))
    await new Promise((done) => setTimeout(done, 500))
    expect(result.current?.value).toBe("This part of the map")
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it("names nothing when the geocoder cannot say", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")))
    act(() => useStudio.getState().setView([-90.5, 30.5, -90, 31]))
    const { result } = renderHook(() => {
      useNameMapView()
      return useMapViewChip()
    })
    await new Promise((done) => setTimeout(done, 500))
    expect(result.current?.value).toBe("This part of the map")
  })
})
