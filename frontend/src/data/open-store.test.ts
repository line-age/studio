import { afterEach, describe, expect, it, vi } from "vitest"

import { storeRows } from "@/test/store-payloads"

import { openStore } from "./open-store"

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe("opening on store", () => {
  /**
   * Store holding these networks, the same three sections in each. A read of
   * a network in `failing` drops. Writes down each read: the network, and
   * whether it was the whole list or the one-row question.
   */
  function store(held: readonly string[], failing: readonly string[] = []) {
    const asked: string[] = []
    vi.stubEnv("VITE_DATA_SOURCE", "store")
    vi.stubEnv("VITE_STORE_BBOX", "")
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) => {
        const { pathname, searchParams } = new URL(url, "http://studio")
        if (pathname !== "/store/sections")
          return Promise.resolve(Response.json([]))
        const network = searchParams.get("network") ?? ""
        const whole = searchParams.get("limit") !== "1"
        asked.push(`${network} ${whole ? "list" : "any?"}`)
        if (failing.includes(network))
          return Promise.reject(new TypeError("no connection"))
        const rows = held.includes(network) ? storeRows() : []
        return Promise.resolve(
          Response.json({
            features: rows.map(({ geometry, ...properties }) => ({
              geometry,
              properties,
            })),
          })
        )
      })
    )
    return asked
  }

  it("reads the usual network at once, and asks which networks there are only after", async () => {
    const asked = store(["gas", "electric"])
    const chosen = vi.fn()
    const opening = openStore(null, chosen)
    expect((await opening.network).sections).toHaveLength(3)
    expect(chosen.mock.calls).toEqual([["gas"]])
    // The list was asked for first and alone.
    expect(asked[0]).toBe("gas list")
    expect(await opening.offered).toEqual(["gas", "electric"])
    expect(asked.slice(1).every((read) => read.endsWith("any?"))).toBe(true)
    expect(asked).toHaveLength(7)
  })

  it("reads the network a link asks for, when it has sections", async () => {
    const asked = store(["gas", "electric"])
    const chosen = vi.fn()
    const network = await openStore("electric", chosen).network
    expect(network.name).toBe("Electric network")
    expect(chosen.mock.calls).toEqual([["electric"]])
    expect(asked.filter((read) => read.endsWith("list"))).toEqual([
      "electric list",
    ])
  })

  it("opens the usual network when the one asked for has no sections", async () => {
    const asked = store(["gas", "electric"])
    const chosen = vi.fn()
    const network = await openStore("water", chosen).network
    expect(network.name).toBe("Gas network")
    expect(chosen.mock.calls).toEqual([["water"], ["gas"]])
    expect(asked.filter((read) => read.endsWith("list"))).toEqual([
      "water list",
      "gas list",
    ])
  })

  it("opens the usual network when a link names no network of store's", async () => {
    store(["gas"])
    const chosen = vi.fn()
    await openStore("not-a-network", chosen).network
    expect(chosen.mock.calls).toEqual([["gas"]])
  })

  it("opens the first network offered when the usual one has no sections", async () => {
    store(["oil", "electric"])
    const chosen = vi.fn()
    const network = await openStore(null, chosen).network
    expect(network.name).toBe("Oil network")
    expect(chosen.mock.calls).toEqual([["gas"], ["oil"]])
  })

  it("says it could not load when store holds no section at all, having read once", async () => {
    const asked = store([])
    await expect(openStore(null, vi.fn()).network).rejects.toThrow(
      "Couldn't load"
    )
    expect(asked.filter((read) => read.endsWith("list"))).toEqual(["gas list"])
  })

  it("opens the usual network when the one asked for cannot be read", async () => {
    store(["gas", "electric"], ["electric"])
    const chosen = vi.fn()
    const network = await openStore("electric", chosen).network
    expect(network.name).toBe("Gas network")
    expect(chosen.mock.calls).toEqual([["electric"], ["gas"]])
  })

  it("fails with the first read's error when the usual network cannot be read", async () => {
    store(["gas"], ["gas"])
    const opening = openStore(null, vi.fn())
    await expect(opening.network).rejects.toThrow("Couldn't load")
    expect(await opening.offered).toEqual(["gas"])
  })
})
