import { useState, type ReactNode } from "react"

import { Chevron } from "@/components/chevron"
import { Unfold } from "@/components/unfold"

/**
 * Heads a group of rows in Details and folds it (Figma GroupHead, `8:415`):
 * Attributes, Style, All 7 sections. A line above it runs the panel's width.
 * It can say one figure.
 */
export function GroupHead({
  title,
  figure,
  folded = false,
  children,
}: {
  /** The group's name, as the person reads it. */
  title: string
  /** What it comes to, said beside its name: "94 mi". */
  figure?: string
  /** Starts folded. */
  folded?: boolean
  /** The group's rows. */
  children: ReactNode
}) {
  const [open, setOpen] = useState(!folded)
  return (
    <section
      aria-label={title}
      className="flex flex-col border-t border-border"
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="mx-1 flex items-center gap-1.5 rounded-md px-2 pt-2 pb-1 text-left outline-none hover:bg-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      >
        <span className="min-w-0 flex-1 truncate type-body-strong text-strong-foreground">
          {title}
        </span>
        {figure && (
          <span className="shrink-0 type-meta text-muted-foreground">
            {figure}
          </span>
        )}
        <Chevron open={open} at="end" className="text-strong-foreground" />
      </button>
      <Unfold open={open}>
        <div className="flex flex-col gap-1 px-3 pt-0.5 pb-2">{children}</div>
      </Unfold>
    </section>
  )
}
