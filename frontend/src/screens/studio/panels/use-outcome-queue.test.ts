import { act, renderHook } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { Question } from "@/data/question"

import { forgetOutcomes, useOutcomeQueue } from "./use-outcome-queue"

/*
 * What came of a card goes to the thread even when the Agent is busy as the
 * press ends (found in review): held until the Agent is free, sent once, kept
 * if the send is refused.
 */

type Ask = (question: Question, onFailed?: () => void) => unknown

function setup(working: boolean, ask: Ask) {
  return renderHook(
    ({ working, ask }) => useOutcomeQueue({ busy: working, ask }, "gas"),
    { initialProps: { working, ask } }
  )
}

const sentOffers = (ask: ReturnType<typeof vi.fn>) =>
  ask.mock.calls.map(([q]) => (q as Question).action?.offer)

beforeEach(() => localStorage.clear())

/** Studio closed and opened again: nothing in memory is left. */
async function reopened() {
  vi.resetModules()
  return (await import("./use-outcome-queue")).useOutcomeQueue
}

describe("useOutcomeQueue", () => {
  it("sends what came of a card left while it was being saved, after Studio was closed", async () => {
    const ask = vi.fn()
    const left = renderHook(() =>
      useOutcomeQueue({ busy: false, ask }, "gas", "chat-1")
    )
    left.unmount()
    left.result.current("offer-1", "done")
    expect(ask).not.toHaveBeenCalled()
    const useQueue = await reopened()
    renderHook(() => useQueue({ busy: false, ask }, "gas", "chat-1"))
    expect(sentOffers(ask)).toEqual(["offer-1"])
    const useAgain = await reopened()
    renderHook(() => useAgain({ busy: false, ask }, "gas", "chat-1"))
    expect(ask).toHaveBeenCalledOnce()
  })

  it("holds nothing more for a chat that was deleted, and keeps the others'", () => {
    const ask = vi.fn()
    const inChat = (chat: string, busy: boolean) =>
      renderHook(() => useOutcomeQueue({ busy, ask }, "gas", chat))
    const first = inChat("chat-1", true)
    act(() => first.result.current("offer-1", "done"))
    const second = inChat("chat-2", true)
    act(() => second.result.current("offer-2", "done"))
    forgetOutcomes("chat-1")
    inChat("chat-1", false)
    inChat("chat-2", false)
    expect(sentOffers(ask)).toEqual(["offer-2"])
  })

  it("holds outcomes for the visit in a browser that keeps nothing", () => {
    const full = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new Error("full")
      })
    const ask = vi.fn()
    const { result, rerender } = setup(true, ask)
    act(() => result.current("offer-1", "done"))
    rerender({ working: false, ask })
    rerender({ working: true, ask })
    rerender({ working: false, ask })
    expect(sentOffers(ask)).toEqual(["offer-1"])
    full.mockRestore()
  })

  it("reads past what it cannot make sense of", () => {
    localStorage.setItem("studio.agent-outcomes", "{ half")
    const ask = vi.fn()
    const { result } = setup(false, ask)
    expect(ask).not.toHaveBeenCalled()
    act(() => result.current("offer-1", "done"))
    expect(sentOffers(ask)).toEqual(["offer-1"])
  })

  it("sends an outcome with the network its card was pressed on, whatever is on screen by then", () => {
    const ask = vi.fn()
    const { result, rerender } = renderHook(
      ({ busy, network }) => useOutcomeQueue({ busy, ask }, network),
      { initialProps: { busy: true, network: "gas" } }
    )
    act(() => result.current("offer-1", "done"))
    rerender({ busy: false, network: "electric" })
    expect(ask.mock.calls[0][0]).toMatchObject({ network: "gas" })
  })

  it("keeps what one chat holds from another, and sends it when that chat is opened again", () => {
    const ask = vi.fn()
    const inChat = (chat: string, working: boolean) =>
      renderHook(() => useOutcomeQueue({ busy: working, ask }, "gas", chat))
    const first = inChat("chat-1", true)
    act(() => first.result.current("offer-1", "done"))
    first.unmount()
    const second = inChat("chat-2", false)
    expect(ask).not.toHaveBeenCalled()
    second.unmount()
    inChat("chat-1", false)
    expect(sentOffers(ask)).toEqual(["offer-1"])
  })

  it("sends at once while the Agent is free", () => {
    const ask = vi.fn()
    const { result } = setup(false, ask)
    act(() => result.current("offer-1", "done", "By you."))
    expect(ask).toHaveBeenCalledOnce()
    expect(ask.mock.calls[0][0]).toEqual({
      words: "Approve",
      about: [],
      network: "gas",
      action: {
        kind: "outcome",
        offer: "offer-1",
        state: "done",
        detail: "By you.",
      },
    })
  })

  it("holds it while the Agent works, and sends it once it is free", () => {
    const ask = vi.fn()
    const { result, rerender } = setup(true, ask)
    act(() => result.current("offer-1", "done"))
    expect(ask).not.toHaveBeenCalled()
    rerender({ working: false, ask })
    expect(sentOffers(ask)).toEqual(["offer-1"])
    rerender({ working: false, ask })
    expect(ask).toHaveBeenCalledOnce()
  })

  it("keeps one the service refused, and sends it when the Agent is next free", () => {
    let refuse = true
    const ask = vi.fn((_: Question, onFailed?: () => void) => {
      if (refuse) onFailed?.()
    })
    const { result, rerender } = setup(false, ask)
    act(() => result.current("offer-1", "declined"))
    expect(ask).toHaveBeenCalledOnce()
    refuse = false
    rerender({ working: true, ask })
    rerender({ working: false, ask })
    expect(sentOffers(ask)).toEqual(["offer-1", "offer-1"])
  })

  it("sends several in the order they were made", () => {
    const ask = vi.fn()
    const { result, rerender } = setup(true, ask)
    act(() => {
      result.current("offer-1", "done")
      result.current("F1", "dismissed")
    })
    rerender({ working: false, ask })
    rerender({ working: true, ask })
    rerender({ working: false, ask })
    expect(sentOffers(ask)).toEqual(["offer-1", "F1"])
  })
})
