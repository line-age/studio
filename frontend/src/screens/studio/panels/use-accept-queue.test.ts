import { act, renderHook, waitFor } from "@testing-library/react"
import { useState } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { AgentStatement } from "@/data/agent/answer"
import type { AgentTurn } from "@/data/agent/use-agent"
import type { Question } from "@/data/question"

import { useAcceptQueue, type Accepting } from "./use-accept-queue"

/* Accepting what a search found: written with its source, then accepted. Invented. */

const wrote = (claim: string, feature = "s-1"): AgentStatement => ({
  kind: "proposed",
  text: "Saved.",
  refs: [{ type: "claim", id: claim, label: "Owner", feature_id: feature }],
})
const refused: AgentStatement = {
  kind: "failure",
  text: "The value breaks a rule.",
  refs: [],
}

const change = vi.fn(async () => true)
const report = vi.fn()
const ask = vi.fn<(question: Question, onFailed?: () => void) => void>()

function setup() {
  let turns: readonly AgentTurn[] = []
  const hook = renderHook(
    (props: { turns: readonly AgentTurn[]; busy: boolean }) => {
      const [queue, setQueue] = useState<readonly Accepting[]>([])
      return useAcceptQueue({
        queue,
        setQueue,
        agent: { ...props, ask },
        network: "gas",
        isPipeline: (id) => id === "p-1",
        change,
        report,
      })
    },
    { initialProps: { turns, busy: false } }
  )
  return {
    hook,
    answer: (finding: string, statement: AgentStatement) => {
      hook.rerender({ turns, busy: true })
      turns = [
        ...turns,
        {
          id: `t${turns.length}`,
          question: {
            words: "Accept",
            about: [],
            network: "gas",
            action: { kind: "propose", finding },
          },
          answer: {
            version: 2,
            checked: true,
            statements: [statement],
            carried: [],
          },
          tools: [],
          steps: [],
        },
      ]
      hook.rerender({ turns, busy: false })
    },
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  change.mockImplementation(async () => true)
})

describe("accepting what a search found", () => {
  it("saves one after another, and records each as it is accepted", async () => {
    const { hook, answer } = setup()
    act(() =>
      hook.result.current.accept([
        { handle: "F1", target: "p-1" },
        { handle: "F2" },
      ])
    )
    expect(ask).toHaveBeenCalledOnce()
    expect(ask.mock.calls[0][0].action).toEqual({
      kind: "propose",
      finding: "F1",
      target: "p-1",
    })
    expect(hook.result.current.stateOf("F2")).toEqual({ state: "saving" })
    answer("F1", wrote("c-1", "p-1"))
    await waitFor(() => expect(ask).toHaveBeenCalledTimes(2))
    expect(change).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "decide-claim",
        verdict: "confirm",
        at: expect.objectContaining({
          owner: "pipeline",
          ownerId: "p-1",
          id: "c-1",
        }),
      })
    )
    expect(hook.result.current.stateOf("F1")).toEqual({ state: "accepted" })
    expect(report.mock.calls).toEqual([["F1", "done"]])
    answer("F2", wrote("c-2"))
    await waitFor(() => expect(report).toHaveBeenCalledTimes(2))
    expect(report.mock.calls).toEqual([
      ["F1", "done"],
      ["F2", "done"],
    ])
  })

  it("says why one was not written, and goes on with the next", async () => {
    const { hook, answer } = setup()
    act(() => hook.result.current.accept([{ handle: "F1" }, { handle: "F2" }]))
    answer("F1", refused)
    await waitFor(() =>
      expect(hook.result.current.stateOf("F1")).toEqual({
        state: "failed",
        text: "The value breaks a rule.",
      })
    )
    await waitFor(() => expect(ask).toHaveBeenCalledTimes(2))
    expect(change).not.toHaveBeenCalled()
  })

  it("asks again when one refused is pressed again, and waits for the new answer", async () => {
    const { hook, answer } = setup()
    act(() => hook.result.current.accept([{ handle: "F1" }]))
    answer("F1", refused)
    await waitFor(() =>
      expect(hook.result.current.stateOf("F1")?.state).toBe("failed")
    )
    act(() => hook.result.current.accept([{ handle: "F1" }]))
    expect(ask).toHaveBeenCalledTimes(2)
    expect(hook.result.current.stateOf("F1")).toEqual({ state: "saving" })
    answer("F1", wrote("c-1"))
    await waitFor(() =>
      expect(hook.result.current.stateOf("F1")).toEqual({ state: "accepted" })
    )
  })

  it("does not write a claim twice when accepting it failed", async () => {
    change.mockRejectedValueOnce(new Error("No answer."))
    const { hook, answer } = setup()
    act(() => hook.result.current.accept([{ handle: "F1" }]))
    answer("F1", wrote("c-1"))
    await waitFor(() =>
      expect(hook.result.current.stateOf("F1")).toEqual({
        state: "failed",
        text: "No answer.",
      })
    )
    act(() => hook.result.current.accept([{ handle: "F1" }]))
    await waitFor(() =>
      expect(hook.result.current.stateOf("F1")).toEqual({ state: "accepted" })
    )
    expect(ask).toHaveBeenCalledOnce()
  })

  it("says so when it is stopped while saving, and can be pressed again", () => {
    vi.useFakeTimers()
    try {
      const { hook } = setup()
      act(() => hook.result.current.accept([{ handle: "F1" }]))
      hook.rerender({ turns: [], busy: true })
      hook.rerender({ turns: [], busy: false })
      expect(hook.result.current.stateOf("F1")).toEqual({ state: "saving" })
      act(() => void vi.advanceTimersByTime(5000))
      expect(hook.result.current.stateOf("F1")).toEqual({
        state: "failed",
        text: "It was stopped before it was saved.",
      })
      act(() => hook.result.current.accept([{ handle: "F1" }]))
      expect(ask).toHaveBeenCalledTimes(2)
    } finally {
      vi.useRealTimers()
    }
  })

  it("says so when the Agent cannot be reached", async () => {
    const { hook } = setup()
    act(() => hook.result.current.accept([{ handle: "F1" }]))
    act(() => ask.mock.calls[0][1]?.())
    expect(hook.result.current.stateOf("F1")).toEqual({
      state: "failed",
      text: "The Agent could not be reached.",
    })
  })
})
