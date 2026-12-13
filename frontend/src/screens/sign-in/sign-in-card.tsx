import type { ReactNode } from "react"

import { cn } from "@/lib/utils"

/**
 * The form every sign-in state is drawn in (Figma "Signing in", `24:2744`):
 * a heading, one line under it, then what the state says and its one
 * button. On the sign-in page it sits on the white half; over the open
 * screen it is a bordered card (`SignInAgain`).
 */
export function SignInCard({
  heading,
  description,
  headingId,
  descriptionId,
  children,
  className,
}: {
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
      <h1 id={headingId} className="type-display text-strong-foreground">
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
