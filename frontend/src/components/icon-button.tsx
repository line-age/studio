import type { ComponentProps } from "react"

import { Button } from "@/components/ui/button"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { isQuietlyFocused } from "@/lib/quiet-focus"

/**
 * An icon-only button, always named by a tooltip (Figma IconButton, `3:74`).
 * The name is spoken too. `on` is for a toggle whose thing is open; `tile`
 * sits on a panel heading.
 */
export function IconButton({
  label,
  kind = "default",
  on,
  children,
  ...props
}: Omit<ComponentProps<typeof Button>, "variant" | "size" | "aria-label"> & {
  /** What it does, in the tooltip and as its spoken name. */
  label: string
  /** Plain, or a tile on a panel heading. */
  kind?: "default" | "tile"
  /** For a toggle: whether the thing it opens is open. */
  on?: boolean
}) {
  return (
    <Tooltip
      onOpenChange={(open, details) => {
        if (
          open &&
          details.reason === "trigger-focus" &&
          isQuietlyFocused(details.trigger)
        )
          details.cancel()
      }}
    >
      <TooltipTrigger
        render={
          <Button
            variant={kind === "tile" ? "tile" : "ghost"}
            size="icon"
            aria-label={label}
            aria-pressed={on}
            {...props}
          />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}
