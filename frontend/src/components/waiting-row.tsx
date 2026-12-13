import type { ReactNode } from "react"

import { Icon } from "@/components/icons/icon"
import { Button } from "@/components/ui/button"

/** What a waiting row can be in (Figma WaitingRow, `8:892`, and its states). */
type WaitingState = "waiting" | "saving" | "out-of-date" | "failed"

/**
 * Anything that saves or costs waits here (Figma WaitingRow, `8:892`; saving
 * `15:1485`; out of date `15:1494`): a title, one grey line, a quiet word to
 * refuse, one button. Search · Not now; Propose · Decline; Approve · Decline;
 * Confirm · Reject. Saving shows its word in place of both. Out of date
 * cannot be approved: Look again rebuilds it. Failed says why, with Try
 * again. `children` show under the row (the passage it rests on, a form).
 */
export function WaitingRow({
  title,
  detail,
  state = "waiting",
  action,
  onAction,
  actionDisabled = false,
  refuse,
  onRefuse,
  refuseDisabled = false,
  saving = "Saving",
  reason,
  onLookAgain,
  label,
  children,
}: {
  /** What would be written or spent: "Make a pipeline from 6 sections". */
  title: string
  /** One grey line: where it comes from, what it touches. */
  detail?: ReactNode
  state?: WaitingState
  /** The one button's word: Approve, Propose, Confirm, Search. */
  action: string
  onAction: () => void
  /** The button cannot be pressed yet (no towns, a field not valid). */
  actionDisabled?: boolean
  /** The quiet word to refuse: Decline, Not now, Reject. */
  refuse?: string
  onRefuse?: () => void
  /** The quiet word cannot be pressed now (the Agent is busy). */
  refuseDisabled?: boolean
  /** The word while it saves: Saving, Proposing. */
  saving?: string
  /** Failed: why, in plain words. */
  reason?: string
  /** Out of date: ask for it again. */
  onLookAgain?: () => void
  /** The row's spoken name; its title by default. */
  label?: string
  children?: ReactNode
}) {
  return (
    <article
      aria-label={label ?? title}
      data-state={state}
      className="flex w-full flex-col gap-2 rounded-lg border border-border bg-card py-1.75 pr-1.5 pl-3"
    >
      <div className="flex items-center gap-1.75">
        <div className="flex min-w-0 flex-1 flex-col gap-px break-words">
          <h3 className="type-body text-foreground">{title}</h3>
          {state === "failed" && reason ? (
            <p role="alert" className="type-label text-destructive">
              {reason}
            </p>
          ) : (
            detail && (
              <p className="type-label text-muted-foreground">{detail}</p>
            )
          )}
        </div>
        {state === "saving" ? (
          <span
            role="status"
            className="shrink-0 type-label text-muted-foreground"
          >
            {saving}..
          </span>
        ) : state === "out-of-date" ? (
          onLookAgain && (
            <Button variant="outline" size="sm" onClick={onLookAgain}>
              Look again
            </Button>
          )
        ) : (
          <>
            {refuse && onRefuse && (
              <button
                type="button"
                onClick={onRefuse}
                disabled={refuseDisabled}
                className="shrink-0 rounded-sm type-label text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-50"
              >
                {refuse}
              </button>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={onAction}
              disabled={actionDisabled}
            >
              <Icon name="arrow-right" className="size-3.5" />
              {state === "failed" ? "Try again" : action}
            </Button>
          </>
        )}
      </div>
      {children}
    </article>
  )
}
