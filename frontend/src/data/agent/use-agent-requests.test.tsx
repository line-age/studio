import { act, renderHook, waitFor } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"

import { useAgent } from "./use-agent"

/*
 * What really goes out: Studio's backend refuses a request that does not say
 * it comes from Studio, so the question and the stream must say it too, and
 * not only the reads that go through the client.
 */

afterEach(() => vi.unstubAllGlobals())

it("gives a question back when its chat was left before it could be sent", async () => {
  const fetched = vi.fn((url: string | URL) =>
    Promise.resolve(
      Response.json(
        String(url).endsWith("/history")
          ? []
          : { values: {}, next: [], tasks: [], metadata: null }
      )
    )
  )
  vi.stubGlobal("fetch", fetched)
  const { result, unmount } = renderHook(() =>
    useAgent("00000000-0000-4000-8000-000000000002")
  )
  const { ask } = result.current
  unmount()
  const onFailed = vi.fn()
  await ask({ words: "Who owned it?", about: [], network: "gas" }, onFailed)
  expect(onFailed).toHaveBeenCalledOnce()
  expect(fetched.mock.calls.map(([url]) => String(url))).not.toContainEqual(
    expect.stringContaining("/commands")
  )
})

/** A server on which a run started elsewhere is going on until it is cancelled. */
function answering(refusesCancel = false) {
  const run = { run_id: "run-1", status: "running" }
  const sent: string[] = []
  vi.stubGlobal(
    "fetch",
    vi.fn((input: string | URL, init: RequestInit = {}) => {
      const { pathname } = new URL(String(input), window.location.origin)
      const path = pathname.replace(/^.*\/threads\/[^/]+/, "")
      sent.push(`${init.method ?? "GET"} ${path}`)
      if (path === "/runs") return Promise.resolve(Response.json([run]))
      if (path === "/runs/run-1/cancel") {
        if (refusesCancel)
          return Promise.resolve(new Response("{}", { status: 400 }))
        run.status = "interrupted"
        return Promise.resolve(Response.json({}))
      }
      if (path === "/history") return Promise.resolve(Response.json([]))
      if (path === "/state")
        return Promise.resolve(
          Response.json({
            values: {},
            next: ["generate_reply"],
            tasks: [],
            metadata: null,
          })
        )
      return new Promise<Response>(() => undefined)
    })
  )
  return { run, sent }
}

it("stops an answer the shared chat was already working on when it was opened", async () => {
  const { run, sent } = answering()
  const { result } = renderHook(() => useAgent())
  await act(() => result.current.stop())
  expect(run.status).toBe("interrupted")
  expect(sent.indexOf("POST /state")).toBeGreaterThan(
    sent.indexOf("POST /runs/run-1/cancel")
  )
})

it("asks for a person's own chat to be stopped, even when it did not start the answer", async () => {
  const { sent } = answering()
  const stopRuns = vi.fn(() => Promise.resolve())
  const { result } = renderHook(() =>
    useAgent("00000000-0000-4000-8000-000000000003", stopRuns)
  )
  await act(() => result.current.stop())
  expect(stopRuns).toHaveBeenCalledOnce()
  expect(sent).toContain("POST /state")
  expect(sent).not.toContain("GET /runs")
})

it("does not take an answer for stopped when the Agent could not be told", async () => {
  const { sent } = answering(true)
  const { result } = renderHook(() => useAgent())
  await act(() => expect(result.current.stop()).rejects.toThrow())
  expect(sent).not.toContain("POST /state")
})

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
