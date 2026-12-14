import { useState } from "react"

import { Icon } from "@/components/icons/icon"
import { cn } from "@/lib/utils"

/** One step of a plan: what it does, and once done what it left ("23 sections"). */
export type PlanStep = {
  label: string
  state: "waiting" | "running" | "done" | "stopped" | "failed"
  note?: string
}

/**
 * The plan for a question that needs more than one tool (Figma `127:667`):
 * shown once, then each step ticks off; the running one is in the Agent's
 * purple. When every step is done it folds to "3 steps, done" and opens
 * again on a click.
 */
export function PlanSteps({ steps }: { steps: PlanStep[] }) {
  const done = steps.filter((s) => s.state === "done").length
  const finished = done === steps.length
  // Opened again by a click once folded; while steps run it always shows.
  const [open, setOpen] = useState(false)
  const shown = finished ? open : true
  const summary = finished
    ? `${steps.length} steps, done`
    : done === 0
      ? `${steps.length} steps`
      : `${done} of ${steps.length} done`
  return (
    <section aria-label="Plan" className="flex flex-col gap-1.5">
      <button
        type="button"
        aria-expanded={shown}
        disabled={!finished}
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-1.5 self-start rounded-sm type-label outline-none focus-visible:ring-2 focus-visible:ring-ring/50 enabled:hover:text-foreground"
      >
        <span className="type-label-strong text-strong-foreground">Plan</span>
        <span className="text-muted-foreground">{summary}</span>
        {finished ? (
          <Icon
            name={open ? "chevron-down" : "chevron-right"}
            className="size-3 text-muted-foreground"
          />
        ) : null}
      </button>
      {shown ? (
        <ol className="flex flex-col gap-1">
          {steps.map((step, i) => (
            <li
              key={`${step.label}-${i}`}
              aria-current={step.state === "running" ? "step" : undefined}
              className="flex items-center gap-2 type-label"
            >
              <StepMark state={step.state} index={i + 1} />
              <span
                className={cn(
                  "min-w-0 flex-1 truncate",
                  step.state === "running"
                    ? "text-agent-working"
                    : step.state === "waiting"
                      ? "text-muted-foreground"
                      : "text-foreground"
                )}
              >
                {step.label}
              </span>
              {step.note ? (
                <span className="shrink-0 type-micro text-muted-foreground">
                  {step.note}
                </span>
              ) : null}
            </li>
          ))}
        </ol>
      ) : null}
    </section>
  )
}

const WORD: Record<PlanStep["state"], string> = {
  waiting: "to do",
  running: "running",
  done: "done",
  stopped: "stopped",
  failed: "failed",
}

function StepMark({
  state,
  index,
}: {
  state: PlanStep["state"]
  index: number
}) {
  return (
    <span
      className={cn(
        "flex size-4 shrink-0 items-center justify-center rounded-full type-micro-strong",
        state === "done" && "bg-primary-subtle text-primary",
        state === "running" && "bg-agent-working-subtle text-agent-working",
        state === "waiting" && "border border-border text-muted-foreground",
        (state === "stopped" || state === "failed") &&
          "bg-band text-muted-foreground"
      )}
    >
      {state === "done" ? (
        <Icon name="check" className="size-3" />
      ) : state === "stopped" || state === "failed" ? (
        <Icon name="close" className="size-3" />
      ) : (
        index
      )}
      <span className="sr-only">, {WORD[state]}</span>
    </span>
  )
}
