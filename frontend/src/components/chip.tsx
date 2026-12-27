import type { ReactNode } from "react"

import { RemoveButton } from "@/components/remove-button"
import { cn } from "@/lib/utils"

/**
 * The left list's choice in the table bar, with a way to take it off
 * (Figma Chip, `3:182`), which puts the list back on All sections.
 */
export function Chip({
  children,
  onRemove,
  removeLabel,
  className,
}: {
  children: ReactNode
  /** Takes the chip off. */
  onRemove: () => void
  /** The cross's spoken name, as "Remove Natural gas". */
  removeLabel: string
  className?: string
}) {
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-1 rounded-lg bg-input py-0.75 pr-1.5 pl-1.75 type-label whitespace-nowrap text-foreground",
        className
      )}
    >
      <span className="truncate">{children}</span>
      <RemoveButton label={removeLabel} onClick={onRemove} />
    </span>
  )
}
