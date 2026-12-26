import type { ReactNode } from "react"

import { AgentIcon } from "@/components/agent-icon"

/**
 * The Agent waiting for a person (Figma `127:248`, "Waiting for you"): the
 * next step spends money or writes to store, so nothing runs. The sparkle
 * is still, and there is no Esc: nothing is running to cancel.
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
      <AgentIcon className="text-agent-working" />
      <span className="min-w-0 flex-1 truncate type-label-strong text-agent-working">
        {words}
      </span>
      {children ? (
        <span className="flex shrink-0 items-center gap-1.5">{children}</span>
      ) : null}
    </div>
  )
}
