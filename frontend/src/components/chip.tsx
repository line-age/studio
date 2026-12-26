import type { ReactNode } from "react"

import { Icon } from "@/components/icons/icon"
import { cn } from "@/lib/utils"

/**
 * The left list's choice in the table bar, with an optional way to take it
 * off (Figma Chip, `3:182`), which puts the list back on All sections.
 */
export function Chip({
  children,
  onRemove,
  removeLabel,
  className,
}: {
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
        "inline-flex max-w-full items-center gap-1 rounded-lg bg-input py-0.75 pr-1.5 pl-1.75 type-label whitespace-nowrap text-foreground",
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
