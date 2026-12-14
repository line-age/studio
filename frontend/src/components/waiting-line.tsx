import type { ReactNode } from "react"

import { AppMark } from "@/components/app-mark"

/**
 * The Agent waiting for a person (Figma `127:248`, "Waiting for you"): the
 * next step spends money or writes to store, so nothing runs. The mark is
 * still, not lit in turn, and there is no Esc: nothing is running to cancel.
 * The buttons are the card's own, Not now then the act.
 */
export function WaitingLine({
  words = "Waiting for you",
  children,
}: {
  /** What it waits for: "Waiting for you". */
  words?: string
  /** The buttons: a quiet Not now, then the act (Search, Approve). */
  children: ReactNode
}) {
  return (
    <div role="status" className="flex w-full items-center gap-1.75">
      <span className="flex size-5 shrink-0 items-center justify-center rounded-md bg-agent-working-subtle text-agent-working">
        <AppMark state="still" fit="icon" className="size-4" />
      </span>
      <span className="min-w-0 flex-1 truncate type-body-strong text-primary">
        {words}
      </span>
      <span className="flex shrink-0 items-center gap-1.5">{children}</span>
    </div>
  )
}
