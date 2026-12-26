import { useState, type ReactNode } from "react"

import { Icon } from "@/components/icons/icon"
import { Unfold } from "@/components/unfold"
import { cn } from "@/lib/utils"

/**
 * Heads a group of rows in Details and folds it (Figma GroupHead, `8:415`):
 * Attributes, Style, Its sections. A line above it runs the panel's width.
 * Folded, it can say one figure.
 */
export function GroupHead({
  title,
  figure,
  folded = false,
  children,
}: {
  /** The group's name, as the person reads it. */
  title: string
  /** What it comes to, said while it is folded: "7", "94 mi". */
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
        className="mx-1 flex items-center gap-1.5 rounded-md px-2 pt-2.5 pb-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset"
      >
        <span className="min-w-0 flex-1 truncate type-body-strong text-strong-foreground">
          {title}
        </span>
        {figure && !open && (
          <span className="shrink-0 animate-in type-meta text-muted-foreground duration-200 fade-in-0">
            {figure}
          </span>
        )}
        <Icon
          name="chevron-down"
          className={cn(
            "size-3.75 text-strong-foreground transition-transform duration-200 ease-out motion-reduce:transition-none",
            open && "rotate-180"
          )}
        />
      </button>
      <Unfold open={open}>
        <div className="flex flex-col gap-1.5 px-3 pt-0.5 pb-3">{children}</div>
      </Unfold>
    </section>
  )
}
