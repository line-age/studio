import type { ReactNode } from "react"

/**
 * A refusal on the sign-in form, in plain words in a grey block (Figma
 * "notice", `24:2615`): what happened, then what to do. A failure is
 * announced as an alert; not being in a team is said, not alarmed.
 */
export function SignInMessage({
  title,
  children,
  alert = false,
}: {
  /** What happened, in one sentence. */
  title: string
  /** What to do, or what did not change. */
  children: ReactNode
  /** Announced at once: a sign-in that failed. */
  alert?: boolean
}) {
  return (
    <div
      role={alert ? "alert" : undefined}
      className="flex w-full flex-col gap-0.75 rounded-lg border border-border bg-band px-3 py-2.5"
    >
      <p className="type-body-strong text-strong-foreground">{title}</p>
      <p className="type-label text-foreground">{children}</p>
    </div>
  )
}
