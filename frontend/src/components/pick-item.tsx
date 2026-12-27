import type { ComponentProps, ReactNode } from "react"

import { Icon } from "@/components/icons/icon"
import { cn } from "@/lib/utils"

/**
 * One choice in a pop-up that also has a search box: the size and look of a
 * menu's item. `chosen` ticks the one held now. The arrow keys reach it from
 * the search box (`lib/pick-keys.ts`).
 */
export function PickItem({
  chosen = false,
  lead,
  children,
  className,
  ...props
}: Omit<ComponentProps<"button">, "type"> & {
  /** The one held now: a tick at the end. */
  chosen?: boolean
  /** Before the words: an icon, or a fact's type. */
  lead?: ReactNode
}) {
  return (
    <button
      type="button"
      data-pick=""
      className={cn(
        "flex h-6.5 w-full items-center gap-1.75 rounded-md px-1.75 text-left type-label text-strong-foreground outline-none hover:bg-hover focus-visible:bg-hover",
        className
      )}
      {...props}
    >
      {lead}
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {chosen && <Icon name="check" className="text-primary" />}
    </button>
  )
}
