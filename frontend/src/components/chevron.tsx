import { Icon } from "@/components/icons/icon"
import { cn } from "@/lib/utils"

/**
 * The chevron of anything that opens in place, turning as it opens over the
 * same 200 ms as what it opens (`Unfold`). Before the words it points right
 * while closed; after them it points down, and up once open. A control that
 * opens a menu keeps a plain `chevron-down`: nothing turns there.
 */
export function Chevron({
  open,
  at = "start",
  className,
}: {
  /** What it stands for is open. */
  open: boolean
  /** Before the words, or after them at the row's end. */
  at?: "start" | "end"
  className?: string
}) {
  return (
    <Icon
      name="chevron-down"
      data-open={open || undefined}
      className={cn(
        "size-3.5 transition-transform duration-200 motion-reduce:transition-none",
        at === "start" ? !open && "-rotate-90" : open && "rotate-180",
        className
      )}
    />
  )
}
