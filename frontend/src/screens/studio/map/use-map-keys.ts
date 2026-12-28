import { useEffect, useEffectEvent } from "react"

import { isTyping } from "@/lib/typing"

import { escapesUsed, useAgentActivity } from "../agent-activity"
import { useStudio } from "../studio-store"

/**
 * The map's keys, wherever the focus is but in a field: V and L pick the
 * tool, Enter ends what is running, and Esc closes one thing at a time.
 */
export function useMapKeys({
  onEnter,
  escOrder,
  escLast,
  toolKeys,
}: {
  /** Says whether there was something for Enter to end. */
  onEnter: () => boolean
  /**
   * What Esc closes of what is in hand, the first to go first. Each closes its thing and says
   * so; false when it is not open, and Esc goes on to the next.
   */
  escOrder: readonly (() => boolean)[]
  /** What Esc closes after that. While the Agent answers, Esc stops it instead. */
  escLast: readonly (() => boolean)[]
  /** Whether V and L pick a tool now: not while the tool bar is away. */
  toolKeys: boolean
}) {
  const setTool = useStudio((s) => s.setTool)

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return
    if (isTyping(event.target)) return
    if (event.key === "Enter") {
      // Enter ends the line, and does not also press the focused tile.
      if (onEnter()) event.preventDefault()
    } else if (event.key === "Escape") {
      if (escOrder.some((close) => close())) escapesUsed.add(event)
      else if (useAgentActivity.getState().activity === "idle")
        escLast.some((close) => close())
    } else if (!toolKeys) return
    else if (event.key === "v" || event.key === "V") setTool("select")
    else if (event.key === "l" || event.key === "L") setTool("lasso")
  })
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKeyDown(event)
    window.addEventListener("keydown", listen)
    return () => window.removeEventListener("keydown", listen)
  }, [])
}
