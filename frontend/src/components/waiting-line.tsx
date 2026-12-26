import type { ReactNode } from "react"

import { AppMark } from "@/components/app-mark"

/**
 * The Agent waiting for a person (Figma `127:248`, "Waiting for you"): the
 * next step spends money or writes to store, so nothing runs. The mark is
 * still, not lit in turn, and there is no Esc: nothing is running to cancel.
 * The buttons are the card's own, Not now then the act. Above the message box
 * it counts what waits in the thread, and Show goes to it.
 */
export function WaitingLine({
  words = "Waiting for you",
  children,
}: {
  /** What it waits for: "Waiting for you". */
  words?: string
  /**
   * The buttons: a quiet Not now, then the act (Search, Approve). Above the
   * message box, Show: the cards in the thread hold their own.
   */
  children?: ReactNode
}) {
  return (
    <div role="status" className="flex w-full items-center gap-1.5">
      <AppMark
        state="still"
        fit="icon"
        className="size-4 shrink-0 text-agent-working"
      />
      <span className="min-w-0 flex-1 truncate type-label-strong text-agent-working">
        {words}
      </span>
      {children ? (
        <span className="flex shrink-0 items-center gap-1.5">{children}</span>
      ) : null}
    </div>
  )
}
