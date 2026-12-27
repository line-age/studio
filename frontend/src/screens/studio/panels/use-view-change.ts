import { use, useEffect } from "react"

import type { ViewChange } from "@/data/agent/answer"

import { useStudio } from "../studio-store"
import type { Said } from "../view-change"
import { AgentCards } from "./agent-cards"

/**
 * What every change to the view the Agent sent shares (Figma section 33):
 * what this visit or the thread says came of it, and the ways to say it was
 * made or undone. What was made is recorded in the thread, so the line
 * reads the same after a reload, where it is past: Undo lives in this visit.
 */
export function useViewChange(change: ViewChange) {
  const cards = use(AgentCards)
  // What this visit made of it: newer than the thread until it catches up.
  const local = useStudio((s) => s.viewsSaid.get(change.id))
  const said: Said | null = local?.line ? { ...local, line: local.line } : null
  const recorded = cards.outcome(change.id)
  const made = said ?? (recorded?.detail ? { line: recorded.detail } : null)
  return {
    /** The line it was made with, from this visit or the thread. */
    made,
    recorded,
    /** Its answer arrived in this visit: a change told to may be made. */
    fresh: cards.fresh?.(change.id) ?? false,
    undone: (local?.undone ?? false) || recorded?.state === "undone",
    /** Say what was made, here and in the thread. */
    done: (words: Said) => {
      useStudio.getState().sayView(change.id, words)
      void cards.report?.(
        change.id,
        "done",
        [words.line, words.note].filter(Boolean).join(" ")
      )
    },
    /**
     * Put the view back as it was before the answer. False when an open
     * geometry edit refused it, and nothing was done.
     */
    undo: (was: Said): boolean => {
      if (!useStudio.getState().undoChatView()) return false
      useStudio.getState().sayView(change.id, { ...was, undone: true })
      void cards.report?.(change.id, "undone", was.line)
      return true
    },
  }
}

/**
 * Told to: made once, by the visit the answer arrived in. A reload, or
 * another tab, never makes it again.
 */
export function useMadeOnArrival(
  change: ViewChange,
  fresh: boolean,
  recorded: unknown,
  make: () => void
) {
  useEffect(() => {
    if (!change.told || !fresh || recorded) return
    if (useStudio.getState().viewsSaid.has(change.id)) return
    make()
    // An open geometry edit refused it: it waits for a press, and is not
    // made by itself later.
    if (!useStudio.getState().viewsSaid.has(change.id))
      useStudio.getState().sayView(change.id, { held: true })
    // Only the answer arriving makes it; the screen changing later does not.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [change.id, change.told, fresh])
}
