import { useEffect, useState } from "react"

import type { OutcomeState, Question } from "@/data/question"

/*
 * What came of a card is sent to the thread as the action `outcome` (plan
 * 2026-11-23-001, D2). The Agent takes one run at a time and refuses a second
 * while one is going, and a press can end while it works (a question sent
 * during the write). So an outcome is held until the Agent is free, sent one
 * at a time in the order made, and kept if the service refuses it, to go when
 * the Agent is next free. Without it a change made in store could lose its
 * record and, after a reload, offer Approve again. What is held belongs to its
 * chat: opened again after another, that chat sends what it still holds.
 */

interface Held {
  id: string
  state: OutcomeState
  detail?: string
  /** The network the card was pressed on. */
  network: string
}

/** What each chat holds, by its id, for as long as the page is open. */
const HELD = new Map<string, readonly Held[]>()

/** The words an outcome is sent with: a press, never shown as a message. */
const WORDS: Record<OutcomeState, string> = {
  done: "Approve",
  declined: "Decline",
  failed: "Approve",
  out_of_date: "Approve",
  dismissed: "Decline",
  undone: "Undo",
}

/** Hands back `report`: what came of a card, sent as soon as it can be. */
export function useOutcomeQueue(
  agent: {
    /** Nothing can be sent now. */
    busy: boolean
    ask: (question: Question, onFailed?: () => void) => unknown
  },
  network: string,
  chat = "shared"
): (id: string, state: OutcomeState, detail?: string) => void {
  // A change to the queue is a reason to look at it again.
  const [added, setAdded] = useState(0)
  const { busy, ask } = agent

  useEffect(() => {
    if (busy) return
    const [next, ...rest] = HELD.get(chat) ?? []
    if (!next) return
    HELD.set(chat, rest)
    ask(
      {
        words: WORDS[next.state],
        about: [],
        network: next.network,
        action: {
          kind: "outcome",
          offer: next.id,
          state: next.state,
          ...(next.detail ? { detail: next.detail } : {}),
        },
      },
      // Refused (a run already going): first in line for the next free turn.
      () => {
        HELD.set(chat, [next, ...(HELD.get(chat) ?? [])])
      }
    )
  }, [busy, ask, added, chat])

  return (id, state, detail) => {
    HELD.set(chat, [
      ...(HELD.get(chat) ?? []),
      { id, state, network, ...(detail ? { detail } : {}) },
    ])
    setAdded((n) => n + 1)
  }
}
