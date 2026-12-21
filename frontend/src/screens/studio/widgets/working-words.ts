import type { IconName } from "@/components/icons/icon"
import type { AgentStep } from "@/data/agent/answer"

import { TOOLS } from "./tool-words"

/** After this long thinking says so (Figma `127:248`). */
const STILL_THINKING_MS = 8000

/** A working line shorter than this is never drawn, so a quick step does not flash. */
const SHOWN_AFTER_MS = 400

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

/** What the working line says while the Agent works, read from its steps. */
export type Working = {
  /**
   * Which state (Figma `127:248`): what the line is keyed by, so a timer
   * starts again when it changes.
   */
  key: string
  words: string
  /** The running tool's icon; none while no tool runs. */
  icon?: IconName
  /** A search: the mark traces its lines. */
  searching: boolean
  /** Thinking: after 8 s the words become "Still thinking". */
  thinking: boolean
  /** Reading the result: drawn only once it has lasted 400 ms. */
  quick: boolean
}

/** A step under way: not done, and not a planned step still waiting. */
function running(step: AgentStep): boolean {
  return !step.done && !step.waiting
}

/**
 * The working line for these steps, `sinceMs` into its state. A search
 * counts cite's steps. A running tool says its words (`tool-words.ts`), never
 * its code name, with a count when the step has one. A plan not started yet
 * is "Planning n steps". Back from a tool it is "Reading the result". Before
 * a tool is chosen it is "Thinking", "Still thinking" after 8 s. Any other
 * step says itself.
 */
export function workingLine(steps: readonly AgentStep[], sinceMs = 0): Working {
  const own = steps.filter((step) => step.by !== "cite")
  const cite = steps.length - own.length
  const plain = { searching: false, thinking: false, quick: false }
  if (cite > 0)
    return {
      ...plain,
      key: "searching",
      words: `Searching: ${cite} ${cite === 1 ? "step" : "steps"} so far`,
      searching: true,
    }
  const now = [...own].reverse().find(running)
  if (now?.tool) {
    const { running: words, icon } = TOOLS[now.tool]
    return { ...plain, key: `tool:${own.indexOf(now)}`, words, icon }
  }
  const planned = own.filter((step) => step.plan)
  const waiting = planned.filter((step) => step.waiting && !step.done)
  const planning = waiting.length > 0 ? planningWords(planned.length) : null
  if (!now && planning) return { ...plain, key: "planning", words: planning }
  if (now?.phase === "reading")
    return {
      ...plain,
      key: `reading:${own.indexOf(now)}`,
      words: readingWords(),
      quick: !shownYet(sinceMs),
    }
  if (!now || now.phase === "thinking")
    return {
      ...plain,
      // Each thinking is its own, by its step (or, between steps, by how many
      // came before), so one after a tool never takes the last one's clock.
      key: `thinking:${now ? own.indexOf(now) : own.length}`,
      words: thinkingWords(sinceMs),
      thinking: true,
    }
  return { ...plain, key: `step:${own.indexOf(now)}`, words: now.text }
}
