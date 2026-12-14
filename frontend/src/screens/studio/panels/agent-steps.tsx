import { DoneLine } from "@/components/done-line"
import { StepDetails } from "@/components/step-details"
import { WorkingLine } from "@/components/working-line"
import type { AgentStep } from "@/data/agent/answer"

import { TOOLS } from "../widgets/tool-words"

/*
 * What the Agent did for an answer (Figma Components `3:3`: WorkingLine,
 * DoneLine "opens", StepDetails; Agent actions board 9). While it works, the
 * one working line with the step under way; once done, one grey line that
 * opens to what it read. It says what was read, never what is true. cite's
 * own lines are watched on the search's row: here a search is one line.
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

/**
 * A step as a label and its value: "Read 2 sections" is READ, "2 sections". A
 * step that names its tool is labelled with the tool's name.
 */
function rowOf(step: AgentStep): { label: string; value: string } {
  if (step.tool) return { label: TOOLS[step.tool].name, value: step.text }
  const [first, ...rest] = step.text.split(" ")
  return rest.length > 0
    ? { label: first, value: rest.join(" ") }
    : { label: "Step", value: step.text }
}

export function AgentSteps({
  steps,
  working,
  onStop,
}: {
  steps: readonly AgentStep[]
  working: boolean
  /** Stops the Agent; the working line's "(esc to cancel)" presses it. */
  onStop?: () => void
}) {
  if (steps.length === 0 && !working) return null
  const own = steps.filter((step) => step.by !== "cite")
  const cite = steps.length - own.length
  if (working) {
    const now = [...own].reverse().find((step) => !step.done)
    const tool = cite > 0 || !now?.tool ? undefined : TOOLS[now.tool]
    return (
      <WorkingLine
        onStop={onStop}
        searching={cite > 0}
        icon={tool?.icon}
        words={
          cite > 0
            ? `Searching: ${cite} ${cite === 1 ? "step" : "steps"} so far`
            : (tool?.running ?? now?.text ?? "Reading the data")
        }
      />
    )
  }
  const reads = readsIn(own)
  const read = `Read ${reads} ${reads === 1 ? "thing" : "things"}`
  const sentence =
    cite > 0
      ? reads === 0
        ? "Searched our sources"
        : `${read}, searched our sources`
      : reads === 0
        ? "Wrote and checked the answer"
        : read
  const rows = own.map(rowOf)
  if (cite > 0)
    rows.push({
      label: "Searched",
      value: `${cite} ${cite === 1 ? "step" : "steps"}, on the search's line`,
    })
  return (
    <DoneLine
      sentence={sentence}
      icon={cite > 0 ? "map" : "ask"}
      details={rows.length > 0 ? <StepDetails rows={rows} /> : undefined}
    />
  )
}
