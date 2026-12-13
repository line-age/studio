import type { ComponentProps } from "react"

import { Icon } from "@/components/icons/icon"
import { TypeBadge } from "@/components/type-badge"
import { cn } from "@/lib/utils"

/**
 * One part of a filter row that opens a menu (Figma FilterField,
 * `13:1086`): the fact, the comparison or the values, as a grey pill with a
 * chevron. Takes the props a menu's trigger hands it.
 */
export function FilterField({
  badge,
  children,
  className,
  ...props
}: ComponentProps<"button"> & {
  /** The fact's type badge, on the fact's own field only. */
  badge?: "text" | "number"
}) {
  return (
    <button
      type="button"
      className={cn(
        "inline-flex h-control-xs max-w-56 shrink-0 items-center gap-1.5 rounded-lg bg-input pr-1.5 pl-2 type-label text-strong-foreground outline-none hover:bg-hover focus-visible:ring-2 focus-visible:ring-ring",
        className
      )}
      {...props}
    >
      {badge && <TypeBadge type={badge} />}
      <span className="truncate">{children}</span>
      <Icon name="chevron-down" className="size-3 shrink-0 text-foreground" />
    </button>
  )
}
