import { useEffect, useState } from "react"

import type { AgentStep } from "@/data/agent/answer"

import { workingLine, type Working } from "../widgets/working-words"

/** How often the line looks at the clock while a timing can change it. */
const TICK_MS = 200

/**
 * The working line for the live steps, with its timings (Figma `127:248`):
 * thinking says "Still thinking" after 8 s, and reading the result is drawn
 * only once it has lasted 400 ms; until then the line before it stays, so a
 * quick step does not flash.
 */
export function useWorkingLine(steps: readonly AgentStep[]): Working {
  const { key, thinking, quick } = workingLine(steps)
  const [clock, setClock] = useState({ key, at: 0, now: 0 })
  useEffect(() => {
    if (!thinking && !quick) return
    const at = Date.now()
    const tick = setInterval(
      () => setClock({ key, at, now: Date.now() }),
      TICK_MS
    )
    return () => clearInterval(tick)
  }, [key, thinking, quick])
  const line = workingLine(steps, clock.key === key ? clock.now - clock.at : 0)
  const [shown, setShown] = useState(line)
  if (!line.quick && (shown.key !== line.key || shown.words !== line.words))
    setShown(line)
  return line.quick ? shown : line
}
