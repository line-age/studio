import { act, renderHook, waitFor } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"

import { useAgent } from "./use-agent"

/*
 * What really goes out: Studio's backend refuses a request that does not say
 * it comes from Studio, so the question and the stream must say it too, and
 * not only the reads that go through the client.
 */

afterEach(() => vi.unstubAllGlobals())

it("says every request to the Agent comes from Studio", async () => {
  const sent: { path: string; fromStudio: string | null }[] = []
  vi.stubGlobal(
    "fetch",
    vi.fn((input: string | URL, init: RequestInit = {}) => {
      const { pathname } = new URL(String(input), window.location.origin)
      sent.push({
        path: pathname.replace(/^.*\/threads\/[^/]+/, ""),
        fromStudio: new Headers(init.headers).get("X-Studio"),
      })
      if (pathname.endsWith("/state"))
        return Promise.resolve(
          Response.json({ values: {}, next: [], tasks: [], metadata: null })
        )
      if (pathname.endsWith("/history"))
        return Promise.resolve(Response.json([]))
      return new Promise<Response>(() => undefined)
    })
  )
  const { result } = renderHook(() =>
    useAgent("00000000-0000-4000-8000-000000000001")
  )
  act(() => {
    result.current.ask({ words: "Who owned it?", about: [], network: "gas" })
  })
  await waitFor(() =>
    expect(sent.map((request) => request.path)).toContain("/commands")
  )
  expect(sent.filter((request) => request.fromStudio !== "1")).toEqual([])
})
