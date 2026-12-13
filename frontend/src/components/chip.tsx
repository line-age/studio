import type { ReactNode } from "react"

import { Icon } from "@/components/icons/icon"
import { cn } from "@/lib/utils"

/**
 * A small named thing with an optional way to take it off (Figma Chip,
 * `3:182`). `context` and `selection` sit in the composer: what the next
 * question is about. `filter` is the left list's choice in the table bar;
 * taking it off puts the list back on All sections.
 */
export function Chip({
  kind,
  children,
  onRemove,
  removeLabel,
  className,
}: {
  /** Where it sits: the composer's context or selection, or a filter. */
  kind: "context" | "selection" | "filter"
  children: ReactNode
  /** Takes the chip off. Without it the chip has no cross. */
  onRemove?: () => void
  /** The cross's spoken name, as "Remove Natural gas". */
  removeLabel?: string
  className?: string
}) {
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-1 type-label whitespace-nowrap",
        kind === "context" &&
          "rounded-full border border-border px-1.75 py-0.5 text-foreground",
        kind === "selection" &&
          "rounded-full bg-state-cited-subtle py-0.5 pr-1.5 pl-1.75 text-state-cited-foreground",
        kind === "filter" &&
          "rounded-lg bg-input py-0.75 pr-1.5 pl-1.75 text-foreground",
        !onRemove && "pr-1.75",
        className
      )}
    >
      <span className="truncate">{children}</span>
      {onRemove && (
        <button
          type="button"
          aria-label={removeLabel}
          onClick={onRemove}
          className="-my-0.5 flex size-4 shrink-0 items-center justify-center rounded-sm hover:bg-hover focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <Icon name="close" className="size-3" />
        </button>
      )}
    </span>
  )
}
