import type { ComponentProps } from "react"

import { Icon } from "@/components/icons/icon"
import { TypeBadge } from "@/components/type-badge"
import { fieldBox } from "@/components/ui/field-box"
import { cn } from "@/lib/utils"

/**
 * One part of a filter row that opens a menu (Figma FilterField,
 * `13:723`): the fact, the comparison or the values, as a grey pill with a
 * chevron; values not chosen yet as a white box with its prompt. Takes the props a menu's trigger hands it.
 */
export function FilterField({
  badge,
  children,
  className,
  empty = false,
  ...props
}: ComponentProps<"button"> & {
  /** The fact's type badge, on the fact's own field only. */
  badge?: "text" | "number"
  /** Nothing chosen yet: a white box with its prompt, as Figma's unfinished row. */
  empty?: boolean
}) {
  return (
    <button
      type="button"
      className={cn(
        fieldBox,
        "inline-flex h-control-xs max-w-56 shrink-0 items-center gap-1.5 pr-1.5 pl-2 focus-visible:ring-2 focus-visible:ring-ring/50",
        empty && "border-border bg-background text-muted-foreground",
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
