import type { ReactNode } from "react"

import { cn } from "@/lib/utils"

/**
 * The form every sign-in state is drawn in (Figma "Signing in", `24:2744`):
 * a heading (the app's mark and name on the page), perhaps one line under it,
 * then what the state says and its one
 * button. On the sign-in page it sits on the white half; over the open
 * screen it is a bordered card (`SignInAgain`).
 */
export function SignInCard({
  mark,
  heading,
  description,
  headingId,
  descriptionId,
  children,
  className,
}: {
  /** The app's mark, before the heading, when the heading is the app's name. */
  mark?: ReactNode
  /** What the page is, in a few words. */
  heading: string
  /** One line under the heading. */
  description?: string
  /** Names the dialog that wraps the card. */
  headingId?: string
  /** Describes the dialog that wraps the card. */
  descriptionId?: string
  /** What the state says and its button. */
  children: ReactNode
  /** The border, padding and shadow when the card floats over the screen. */
  className?: string
}) {
  return (
    <div className={cn("flex w-90 max-w-full flex-col gap-4", className)}>
      <h1
        id={headingId}
        className="flex items-center gap-2 type-display text-strong-foreground"
      >
        {mark}
        {heading}
      </h1>
      {description && (
        <p id={descriptionId} className="type-body text-foreground">
          {description}
        </p>
      )}
      {children}
    </div>
  )
}
