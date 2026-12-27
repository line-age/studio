import type { ComponentProps } from "react"

import { Icon } from "@/components/icons/icon"
import { cn } from "@/lib/utils"

/**
 * The small × that takes one thing off: a chip, a filter row, an attachment,
 * a search. Drawn 16 or 20 square, but always pressed on 24 (WCAG 2.2, target
 * size), so a chip stays small and the × is still easy to hit.
 */
export function RemoveButton({
  label,
  size = "sm",
  className,
  ...props
}: Omit<ComponentProps<"button">, "children" | "aria-label" | "type"> & {
  /** What it takes off, spoken: "Remove the Owner filter". */
  label: string
  /** 16 inside a chip or a field; 20 at the end of a row. */
  size?: "sm" | "md"
}) {
  return (
    <button
      type="button"
      aria-label={label}
      className={cn(
        "relative flex shrink-0 items-center justify-center rounded-sm text-muted-foreground outline-none after:absolute hover:bg-hover hover:text-strong-foreground focus-visible:ring-2 focus-visible:ring-ring active:bg-secondary-hover",
        size === "sm" ? "size-4 after:-inset-1" : "size-5 after:-inset-0.5",
        className
      )}
      {...props}
    >
      <Icon name="close" className="size-3" />
    </button>
  )
}
