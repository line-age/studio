import type { ComponentProps } from "react"

import { formatCount } from "@/data/derive"
import { cn } from "@/lib/utils"

/**
 * One of the left list's sets: All sections or Unplaced, with its count
 * (Figma SetRow, `4:117`). A click sets what the map and the table show;
 * the one in force is marked as current.
 */
export function SetRow({
  label,
  count,
  current = false,
  className,
  ...props
}: Omit<ComponentProps<"button">, "children"> & {
  /** What the set is: "All sections", "Unplaced". */
  label: string
  /** How many sections it holds. */
  count: number
  /** It is the set the centre shows. */
  current?: boolean
}) {
  return (
    <button
      type="button"
      aria-current={current || undefined}
      className={cn(
        "flex h-7 w-full items-center gap-1.5 rounded-lg px-1.75 text-left outline-none hover:bg-band focus-visible:ring-2 focus-visible:ring-ring/50",
        current && "bg-primary-subtle hover:bg-primary-subtle",
        className
      )}
      {...props}
    >
      <span
        className={cn(
          "min-w-0 flex-1 truncate",
          current
            ? "type-label-strong text-primary"
            : "type-label text-foreground"
        )}
      >
        {label}
      </span>
      <span
        className={cn(
          "shrink-0 type-meta",
          current ? "text-primary" : "text-muted-foreground"
        )}
      >
        {formatCount(count)}
      </span>
    </button>
  )
}
