import { afterEach, describe, expect, it, vi } from "vitest"

import { forgetStartSettings, readStartSettings, setting } from "./settings"

afterEach(() => {
  vi.unstubAllEnvs()
  forgetStartSettings()
})

function answering(response: Response | Error) {
  return vi.fn(() =>
    response instanceof Error
      ? Promise.reject(response)
      : Promise.resolve(response)
  )
}

describe("settings given when the container starts", () => {
  it("asks for them once, uncached, at /config.json", async () => {
    const read = answering(Response.json({}))
    await readStartSettings(read)
    expect(read).toHaveBeenCalledTimes(1)
    expect(read).toHaveBeenCalledWith(
      "/config.json",
      expect.objectContaining({ cache: "no-store" })
    )
  })

  it("take the place of the Mapbox token and network built in", async () => {
    vi.stubEnv("VITE_MAPBOX_TOKEN", "pk.built")
    vi.stubEnv("VITE_STORE_NETWORK", "gas")
    await readStartSettings(
      answering(
        Response.json({ mapboxToken: "pk.started", storeNetwork: "electric" })
      )
    )
    expect(setting("VITE_MAPBOX_TOKEN")).toBe("pk.started")
    expect(setting("VITE_STORE_NETWORK")).toBe("electric")
  })

  it("leave what was built in when a value is empty", async () => {
    vi.stubEnv("VITE_MAPBOX_TOKEN", "pk.built")
    await readStartSettings(
      answering(Response.json({ mapboxToken: "", storeNetwork: "" }))
    )
    expect(setting("VITE_MAPBOX_TOKEN")).toBe("pk.built")
    expect(setting("VITE_STORE_NETWORK")).toBe("")
  })

  it("never change the data source, the fixture, the area or sign-in", async () => {
    vi.stubEnv("VITE_DATA_SOURCE", "store")
    vi.stubEnv("VITE_AUTH", "")
    await readStartSettings(
      answering(
        Response.json({
          dataSource: "fixture",
          auth: "local",
          VITE_AUTH: "local",
          VITE_DATA_SOURCE: "fixture",
        })
      )
    )
    expect(setting("VITE_DATA_SOURCE")).toBe("store")
    expect(setting("VITE_AUTH")).toBe("")
  })

  it.each([
    ["not there", new Response("", { status: 404 })],
    [
      "the app's page in its place",
      new Response("<!doctype html>", { status: 200 }),
    ],
    ["of the wrong shape", Response.json({ mapboxToken: 42 })],
    ["not answered", new TypeError("no connection")],
  ])("change nothing when the file is %s", async (_, response) => {
    vi.stubEnv("VITE_MAPBOX_TOKEN", "pk.built")
    await expect(readStartSettings(answering(response))).resolves.toBe(
      undefined
    )
    expect(setting("VITE_MAPBOX_TOKEN")).toBe("pk.built")
  })

  it("with neither, there is no token", async () => {
    vi.stubEnv("VITE_MAPBOX_TOKEN", "")
    await readStartSettings(answering(new Response("", { status: 404 })))
    expect(setting("VITE_MAPBOX_TOKEN")).toBe("")
  })
})
