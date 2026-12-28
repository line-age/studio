import { useEffect, useRef, useState } from "react"

import type { AgentTurn } from "@/data/agent/use-agent"
import type { Change } from "@/data/changes"
import type { OutcomeState, Question } from "@/data/question"

/** A finding a person accepted, and the pipeline it goes to when not its section. */
export type Accepting = { handle: string; target?: string }

/** What came of accepting a finding, while this page is open. */
export type AcceptState =
  | { state: "saving" }
  | { state: "accepted" }
  | { state: "failed"; text: string }

type Saved = { claim: string; feature: string } | { refused: string }

/** What the Agent wrote for a finding: its claim, or why it wrote none. */
function savedIn(
  turns: readonly AgentTurn[],
  handle: string
): Saved | undefined {
  const line = turns.findLast(
    (turn) => turn.question.action?.finding === handle && turn.answer
  )?.answer?.statements[0]
  if (!line) return undefined
  const ref = line.refs.find((r) => r.type === "claim")
  return line.kind === "proposed" && ref?.feature_id
    ? { claim: ref.id, feature: ref.feature_id }
    : { refused: line.text }
}

/**
 * Accepts what a search found, one finding at a time: the Agent writes the
 * claim with its source, then it is accepted as the person's own decision. The
 * thread records each once all are done. One that fails says why and can be
 * pressed again; a claim already written is not written twice.
 */
export function useAcceptQueue({
  agent,
  network,
  isPipeline,
  change,
  report,
}: {
  agent: {
    turns: readonly AgentTurn[]
    busy: boolean
    ask: (question: Question, onFailed?: () => void) => unknown
  }
  network: string
  isPipeline: (id: string) => boolean
  change: (change: Change) => Promise<boolean>
  report: (id: string, state: OutcomeState) => void
}) {
  const [queue, setQueue] = useState<readonly Accepting[]>([])
  const [states, setStates] = useState<ReadonlyMap<string, AcceptState>>(
    new Map()
  )
  const doing = useRef<string | null>(null)
  const before = useRef(0)
  const done = useRef<string[]>([])
  const { turns, busy, ask } = agent

  const settle = (handle: string, state: AcceptState) => {
    doing.current = null
    if (state.state === "accepted") done.current.push(handle)
    setStates((now) => new Map(now).set(handle, state))
    setQueue((now) => now.filter((item) => item.handle !== handle))
  }

  useEffect(() => {
    if (busy) return
    const [next] = queue
    if (!next) {
      for (const handle of done.current.splice(0)) report(handle, "done")
      return
    }
    const { handle, target } = next
    const saved = savedIn(turns, handle)
    if (saved && "claim" in saved) {
      if (doing.current === `accept ${handle}`) return
      doing.current = `accept ${handle}`
      void change({
        kind: "decide-claim",
        at: {
          owner: isPipeline(saved.feature) ? "pipeline" : "section",
          ownerId: saved.feature,
          attribute: "",
          index: 0,
          id: saved.claim,
        },
        verdict: "confirm",
      }).then(
        () => settle(handle, { state: "accepted" }),
        (error: unknown) =>
          settle(handle, {
            state: "failed",
            text: error instanceof Error ? error.message : String(error),
          })
      )
      return
    }
    if (doing.current === `write ${handle}`) {
      if (saved && savedIn(turns.slice(before.current), handle))
        settle(handle, { state: "failed", text: saved.refused })
      return
    }
    doing.current = `write ${handle}`
    before.current = turns.length
    ask(
      {
        words: `Accept ${handle}`,
        about: [],
        network,
        action: { kind: "propose", finding: handle, ...(target && { target }) },
      },
      () =>
        settle(handle, {
          state: "failed",
          text: "The Agent could not be reached.",
        })
    )
  })

  return {
    accept: (items: readonly Accepting[]) => {
      setStates(
        (now) =>
          new Map([
            ...now,
            ...items.map((i) => [i.handle, { state: "saving" }] as const),
          ])
      )
      setQueue((now) => [...now, ...items])
    },
    stateOf: (handle: string): AcceptState | undefined => states.get(handle),
  }
}
