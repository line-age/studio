import { readFileSync } from "node:fs"
import { resolve } from "node:path"

import { afterEach, describe, expect, it, vi } from "vitest"

import {
  loadNetwork,
  pickNetwork,
  sampleNetworks,
  storeNetworks,
} from "./load-network"

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

const sample = (name: string) =>
  readFileSync(resolve(__dirname, "../../public/fixtures", name), "utf8")

/** fetch that serves the sample's files and writes down what was asked. */
function serveSample() {
  const asked: string[] = []
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) => {
      asked.push(url)
      return Promise.resolve(new Response(sample(url.split("/").pop()!)))
    })
  )
  return asked
}

describe("which network opens", () => {
  it("is the one asked for, when it is offered", () => {
    expect(pickNetwork("electric", ["gas", "electric"])).toBe("electric")
  })

  it("is natural gas when the one asked for has no sections, or none is asked for", () => {
    expect(pickNetwork("water", ["gas", "electric"])).toBe("gas")
    expect(pickNetwork(null, ["gas", "electric"])).toBe("gas")
  })

  it("is the first offered when natural gas has no sections", () => {
    expect(pickNetwork(null, ["oil", "electric"])).toBe("oil")
  })

  it("is the usual one when nothing is offered: there is one network", () => {
    expect(pickNetwork("electric", [])).toBe("gas")
  })
})

describe("the sample's networks", () => {
  it("are natural gas and electricity, a file each", async () => {
    expect(sampleNetworks()).toEqual(["gas", "electric"])
    const asked = serveSample()
    expect((await loadNetwork("gas")).network).toBeUndefined()
    expect((await loadNetwork("electric")).network).toBe("electric")
    expect(asked).toEqual([
      "/fixtures/sample.json",
      "/fixtures/sample-electric.json",
    ])
  })

  it("give way to a fixture of one's own: one network, nothing to switch to", async () => {
    vi.stubEnv("VITE_FIXTURE_URL", "/fixtures/local/sample.json")
    expect(sampleNetworks()).toEqual([])
    const asked = serveSample()
    await loadNetwork("electric")
    expect(asked).toEqual(["/fixtures/local/sample.json"])
  })
})

describe("store's networks", () => {
  const answering = (held: readonly string[]) =>
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) => {
        const network = new URL(url, "http://studio").searchParams.get(
          "network"
        )
        return Promise.resolve(
          Response.json({
            features: held.includes(network ?? "") ? [{ id: "a row" }] : [],
          })
        )
      })
    )

  it("are those that answer one row of sections, asked one small read each", async () => {
    answering(["gas", "electric"])
    expect(await storeNetworks()).toEqual(["gas", "electric"])
    const asked = vi
      .mocked(fetch)
      .mock.calls.map(([url]) => String(url).split("?")[1])
    expect(asked).toHaveLength(6)
    expect(asked.every((query) => query.endsWith("limit=1"))).toBe(true)
  })

  it("are the one the screen opens on when store holds none, or cannot say", async () => {
    answering([])
    expect(await storeNetworks()).toEqual(["gas"])
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.reject(new TypeError("no connection")))
    )
    expect(await storeNetworks()).toEqual(["gas"])
  })
})
