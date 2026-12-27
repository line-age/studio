import { useState } from "react"

import { Icon } from "@/components/icons/icon"
import { Chevron } from "@/components/chevron"
import { Unfold } from "@/components/unfold"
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
        className="flex items-center gap-1.5 self-start rounded-sm type-micro outline-none focus-visible:ring-2 focus-visible:ring-ring/50 enabled:hover:text-foreground"
      >
        <span className="type-micro-strong text-strong-foreground">Plan</span>
        <span className="text-muted-foreground">{summary}</span>
        {finished ? (
          <Chevron open={open} className="size-3 text-muted-foreground" />
        ) : null}
      </button>
      <Unfold open={shown}>
        <ol className="flex flex-col">
          {steps.map((step, i) => {
            const last = i === steps.length - 1
            return (
              <li
                key={`${step.label}-${i}`}
                aria-current={step.state === "running" ? "step" : undefined}
                className="flex items-start gap-2"
              >
                <span className="flex flex-col items-center gap-0.5 self-stretch pt-0.5">
                  <StepMark state={step.state} />
                  {last ? null : (
                    <span
                      className={cn(
                        "w-px flex-1 rounded-full",
                        step.state === "done"
                          ? "bg-off-foreground"
                          : "bg-border"
                      )}
                    />
                  )}
                </span>
                <span
                  className={cn(
                    "flex min-w-0 flex-1 items-start gap-1.5",
                    !last && "pb-2.5"
                  )}
                >
                  <span
                    className={cn(
                      "min-w-0 flex-1 truncate",
                      step.state === "running"
                        ? "type-label-strong text-agent-working"
                        : step.state === "waiting"
                          ? "type-label text-foreground"
                          : "type-label text-muted-foreground"
                    )}
                  >
                    {step.label}
                  </span>
                  {step.note ? (
                    <span className="shrink-0 type-micro text-muted-foreground">
                      {step.note}
                    </span>
                  ) : null}
                </span>
              </li>
            )
          })}
        </ol>
      </Unfold>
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

/**
 * A step's mark on the rail (Figma `130:441`): an empty ring waiting, a
 * purple ring with a dot running, a tick done, a cross stopped or failed.
 */
function StepMark({ state }: { state: PlanStep["state"] }) {
  return (
    <span
      className={cn(
        "flex size-3.5 shrink-0 items-center justify-center rounded-full",
        state === "waiting" && "border-[1.5px] border-border bg-background",
        state === "running" &&
          "border-[1.5px] border-agent-working bg-background",
        state === "done" && "bg-input text-muted-foreground",
        (state === "stopped" || state === "failed") &&
          "bg-band text-muted-foreground"
      )}
    >
      {state === "done" ? (
        <Icon name="check" className="size-2.5" />
      ) : state === "stopped" || state === "failed" ? (
        <Icon name="close" className="size-2.5" />
      ) : state === "running" ? (
        <span className="size-1.5 rounded-full bg-agent-working" />
      ) : null}
      <span className="sr-only">, {WORD[state]}</span>
    </span>
  )
}
