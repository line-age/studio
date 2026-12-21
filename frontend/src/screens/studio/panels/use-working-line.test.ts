import { act, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { AgentStep } from "@/data/agent/answer"

import { useWorkingLine } from "./use-working-line"

const thinking = { text: "Reading the data", done: false, phase: "thinking" }
const tool = { text: "count_sections", done: false, tool: "count" }

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe("the working line's clock", () => {
  it("starts again when thinking starts again after a tool", () => {
    const { result, rerender } = renderHook(
      (steps: readonly AgentStep[]) => useWorkingLine(steps),
      { initialProps: [thinking] as AgentStep[] }
    )
    act(() => vi.advanceTimersByTime(9000))
    expect(result.current.words).toBe("Still thinking")

    rerender([{ ...thinking, done: true }, tool] as AgentStep[])
    rerender([
      { ...thinking, done: true },
      { ...tool, done: true },
      thinking,
    ] as AgentStep[])
    // The first thinking's nine seconds are not this one's.
    expect(result.current.words).toBe("Thinking")
  })
})
