import { useEffect, useState } from "react"
import { z } from "zod"

import type { OutcomeState, Question } from "@/data/question"

/*
 * What came of a card is sent to the thread as the action `outcome` (plan
 * 2026-11-23-001, D2). The Agent takes one run at a time and refuses a second
 * while one is going, and a press can end while it works (a question sent
 * during the write). So an outcome is held until the Agent is free, sent one
 * at a time in the order made, and kept if the service refuses it, to go when
 * the Agent is next free. Without it a change made in store could lose its
 * record and, after a reload, offer Approve again. What is held belongs to its
 * chat and is kept in this browser: opened again, after another chat or after
 * Studio was closed, that chat sends what it still holds.
 */

const held = z.object({
  id: z.string(),
  state: z.enum([
    "done",
    "declined",
    "failed",
    "out_of_date",
    "dismissed",
    "undone",
  ]),
  detail: z.string().optional(),
  /** The network the card was pressed on. */
  network: z.string(),
})
type Held = z.infer<typeof held>

/** What each chat holds, by its thread's id. */
const kept = z.record(z.string(), held.array())
type Kept = z.infer<typeof kept>

const KEY = "studio.agent-outcomes"
/** The one chat of someone not signed in. */
const SHARED = "shared"

/** What a browser that keeps nothing holds, for as long as the page is open. */
let unkept: Kept | null = null

function read(): Kept {
  if (unkept) return unkept
  try {
    const raw = localStorage.getItem(KEY)
    const parsed = kept.safeParse(raw === null ? {} : JSON.parse(raw))
    return parsed.success ? parsed.data : {}
  } catch {
    return {}
  }
}

const heldIn = (chat: string): readonly Held[] => read()[chat] ?? []

function hold(chat: string, outcomes: readonly Held[]) {
  const all = { ...read() }
  if (outcomes.length > 0) all[chat] = [...outcomes]
  else delete all[chat]
  try {
    localStorage.setItem(KEY, JSON.stringify(all))
    unkept = null
  } catch {
    unkept = all
  }
}

/** Drops what a chat still holds: it was deleted, or cleared. */
export const forgetOutcomes = (chat = SHARED) => hold(chat, [])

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
  chat = SHARED,
  /** Held, not sent: something else is asking the Agent one thing after another. */
  paused = false
): (id: string, state: OutcomeState, detail?: string) => void {
  // A change to the queue is a reason to look at it again.
  const [added, setAdded] = useState(0)
  const { busy, ask } = agent

  useEffect(() => {
    if (busy || paused) return
    const [next, ...rest] = heldIn(chat)
    if (!next) return
    hold(chat, rest)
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
        hold(chat, [next, ...heldIn(chat)])
      }
    )
  }, [busy, paused, ask, added, chat])

  return (id, state, detail) => {
    hold(chat, [
      ...heldIn(chat),
      { id, state, network, ...(detail ? { detail } : {}) },
    ])
    setAdded((n) => n + 1)
  }
}
