import { DoneLine } from "@/components/done-line"
import { StepDetails } from "@/components/step-details"
import { WorkingLine } from "@/components/working-line"
import type { AgentStep } from "@/data/agent/answer"

import { TOOLS } from "../widgets/tool-words"
import { PlanSteps, type PlanStep } from "../widgets/plan-steps"
import { StepEnd } from "../widgets/step-end"
import { finishedWords } from "../widgets/tool-words"
import { useWorkingLine } from "./use-working-line"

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
  /** Stops the Agent; the working line's "esc to cancel" presses it. */
  onStop?: () => void
}) {
  if (steps.length === 0 && !working) return null
  const own = steps.filter((step) => step.by !== "cite")
  const cite = steps.length - own.length
  if (working) return <Working steps={steps} onStop={onStop} />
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
  // A plan's steps are drawn as the plan, folded (Figma `127:667`), not as rows.
  const plan = own.filter((step) => step.plan)
  const rows = own.filter((step) => !step.plan).map(rowOf)
  if (cite > 0)
    rows.push({
      label: "Searched",
      value: `${cite} ${cite === 1 ? "step" : "steps"}, on the search's line`,
    })
  const done = (
    <DoneLine
      sentence={sentence}
      icon={cite > 0 ? "map" : "ask"}
      details={rows.length > 0 ? <StepDetails rows={rows} /> : undefined}
    />
  )
  if (plan.length < 2) return done
  return (
    <div className="flex flex-col gap-2">
      <PlanSteps steps={plan.map(planStep)} />
      {done}
    </div>
  )
}

/** A planned tool as the plan lists it. */
function planStep(step: AgentStep): PlanStep {
  return {
    label: step.tool ? TOOLS[step.tool].running : step.text,
    state: planState(step),
  }
}

/**
 * A planned tool's place in the plan. One still waiting when its run ended
 * never ran: stopped.
 */
function planState(step: AgentStep): PlanStep["state"] {
  if (step.failed) return "failed"
  if (step.waiting) return step.done ? "stopped" : "waiting"
  return step.done ? "done" : "running"
}

/**
 * While the Agent works (Figma `127:667`): the plan when it asked for more
 * than one tool at once, each tool that ended as its line, then the one
 * working line, always last.
 */
function Working({
  steps,
  onStop,
}: {
  steps: readonly AgentStep[]
  onStop?: () => void
}) {
  const line = useWorkingLine(steps)
  const tools = steps.filter((step) => step.by !== "cite" && step.tool)
  const plan = tools.filter((step) => step.plan)
  const ended = tools.filter((step) => step.done)
  return (
    <div className="flex flex-col gap-2">
      {plan.length > 1 ? <PlanSteps steps={plan.map(planStep)} /> : null}
      {ended.map((step, i) => {
        if (!step.tool) return null
        const ending = step.failed
          ? "failed"
          : step.nothing
            ? "nothing"
            : "done"
        return (
          <StepEnd
            key={`${step.tool}-${i}`}
            ending={ending}
            icon={TOOLS[step.tool].icon}
            sentence={finishedWords(step.tool, ending)}
          />
        )
      })}
      <WorkingLine
        onStop={onStop}
        searching={line.searching}
        icon={line.icon}
        words={line.words}
      />
    </div>
  )
}
