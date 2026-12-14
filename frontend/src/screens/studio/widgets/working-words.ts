/** After this long thinking says so (Figma `127:248`). */
export const STILL_THINKING_MS = 8000

/** A working line shorter than this is never drawn, so a quick step does not flash. */
export const SHOWN_AFTER_MS = 400

/** The working line's words while the Agent thinks, by how long it has been. */
export function thinkingWords(elapsedMs: number): string {
  return elapsedMs >= STILL_THINKING_MS ? "Still thinking" : "Thinking"
}

/** "Planning 3 steps": only when more than one tool is needed. */
export function planningWords(steps: number): string | null {
  return steps > 1 ? `Planning ${steps} steps` : null
}

/** "Reading 81 passages", or "Reading the result" with no count. */
export function readingWords(count?: number, noun?: string): string {
  return count !== undefined && noun
    ? `Reading ${count.toLocaleString("en-GB")} ${noun}`
    : "Reading the result"
}

/** Whether a step that has run this long is drawn at all. */
export function shownYet(elapsedMs: number): boolean {
  return elapsedMs >= SHOWN_AFTER_MS
}
