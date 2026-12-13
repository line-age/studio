import { useState } from "react"

import { AppMark } from "@/components/app-mark"
import { Icon } from "@/components/icons/icon"
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "@/components/ui/trace"
import type { AgentStep } from "@/data/agent/answer"

/*
 * What the Agent did for an answer: its store reads, a search by cite and the
 * check, in plain words (Figma section 13, the chain of thought). Built as AI
 * Elements' Chain of Thought, on the stock Trace: above the answer, open while
 * it works and folded once it is done; the step under way shimmers. It says what
 * was read, never what is true, so it is quiet: small, grey, no state colour.
 * cite's own lines are watched on the search card alone (Figma section 32,
 * board A): here a search is one line that says how far it got and where to
 * look.
 */

/** "Read 10 sections and 2 pipelines" counts as 12; any other read as one. */
function readsIn(steps: readonly AgentStep[]): number {
  return steps.reduce((sum, step) => {
    const counts = [
      ...step.text.matchAll(/(\d+) (?:sections?|pipelines?|features?)/g),
    ]
    if (step.text.startsWith("Read ") && counts.length > 0)
      return sum + counts.reduce((n, m) => n + Number(m[1]), 0)
    return sum + (step.text.startsWith("Read ") ? 1 : 0)
  }, 0)
}

export function AgentSteps({
  steps,
  working,
}: {
  steps: readonly AgentStep[]
  working: boolean
}) {
  const [opened, setOpened] = useState(false)
  if (steps.length === 0 && !working) return null
  const own = steps.filter((step) => step.by !== "cite")
  const cite = steps.length - own.length
  const reads = readsIn(own)
  const read = `Read ${reads} ${reads === 1 ? "thing" : "things"}`
  const label = working
    ? "Reading the data"
    : cite > 0
      ? reads === 0
        ? "Searched our sources"
        : `${read}, searched our sources`
      : reads === 0
        ? "Wrote and checked the answer"
        : read
  const lines: AgentStep[] =
    cite === 0
      ? own
      : [
          ...own,
          working
            ? {
                text: `Searching: ${cite} ${cite === 1 ? "step" : "steps"} so far, on the search card`,
                done: false,
              }
            : {
                text: `Searched: ${cite} ${cite === 1 ? "step" : "steps"}, on the search card`,
                done: true,
              },
        ]
  const open = working || opened
  return (
    <TraceCollapsible
      open={open}
      onOpenChange={(next) => setOpened(next)}
      disabled={working}
    >
      <TraceCollapsibleTrigger>
        <TraceLine status={working ? "running" : undefined}>
          <TraceIcon>
            {working ? (
              <AppMark fit="icon" state="thinking" />
            ) : (
              <Icon name="search" />
            )}
          </TraceIcon>
          <TraceTitle>{label}</TraceTitle>
        </TraceLine>
      </TraceCollapsibleTrigger>
      <TraceCollapsibleContent>
        <Trace role="list" aria-label="What the Agent did">
          {lines.map((step, i) => (
            <div key={i} role="listitem">
              <TraceLine status={step.done ? undefined : "running"}>
                <TraceIcon>
                  <Icon name={step.done ? "check" : "history"} />
                </TraceIcon>
                <TraceTitle>{step.text}</TraceTitle>
              </TraceLine>
            </div>
          ))}
        </Trace>
      </TraceCollapsibleContent>
    </TraceCollapsible>
  )
}
