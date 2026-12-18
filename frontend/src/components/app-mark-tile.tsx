import { AppMark } from "@/components/app-mark"
import { cn } from "@/lib/utils"

/**
 * The app mark on its blue tile (Figma AppMarkTile, `4:54`). It stands still
 * in the top bar and beside the app's name; on the sign-in page it grows
 * once while signing in.
 */
export function AppMarkTile({
  size = "sm",
  state = "still",
  className,
}: {
  /** `sm` (22) in the top bar, `default` (24) on the sign-in page. */
  size?: "sm" | "default"
  /** `grow` plays once, while signing in; `thinking` while the network is read. */
  state?: "still" | "grow" | "thinking"
  className?: string
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground",
        size === "sm" ? "size-5.5" : "size-6",
        className
      )}
    >
      <AppMark
        state={state}
        className={size === "sm" ? "size-4.5" : "size-6"}
      />
    </span>
  )
}
