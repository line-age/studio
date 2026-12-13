import { cn } from "@/lib/utils"

/**
 * A pipeline's colour on the map, as a small filled circle, 10 across (the
 * owner, 2026-12-13). With no colour given it is the map's own line colour,
 * so every pipeline has one. The left list's rows and Details' colour
 * choice draw it, so a colour reads the same everywhere. It says nothing by
 * itself: the name beside it does.
 */
export function ColourSwatch({
  color,
  faint = false,
  className,
}: {
  /** The colour, as the map draws it; none, the map's own line colour. */
  color?: string
  /** Its pipeline is hidden on the map: drawn in the off colour. */
  faint?: boolean
  className?: string
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "block size-2.5 shrink-0 rounded-full",
        faint ? "bg-off-foreground" : !color && "bg-foreground",
        className
      )}
      style={faint || !color ? undefined : { backgroundColor: color }}
    />
  )
}
