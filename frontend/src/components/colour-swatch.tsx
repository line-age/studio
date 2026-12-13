import { cn } from "@/lib/utils"

/**
 * A colour given to a pipeline, as a small filled square: 10 square, radius
 * sm, the smallest on the scale (Figma's swatch in MapKey, `14:1473`, has
 * 2, which the scale does not hold). The left list's
 * rows, the map key and Details' colour choice draw it, so a colour reads
 * the same everywhere (the owner, 2026-12-13). It says nothing by itself:
 * the name beside it does.
 */
export function ColourSwatch({
  color,
  faint = false,
  className,
}: {
  /** The colour, as the map draws it. */
  color: string
  /** Its pipeline is hidden on the map: drawn in the off colour. */
  faint?: boolean
  className?: string
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "block size-2.5 shrink-0 rounded-sm",
        faint && "bg-off-foreground",
        className
      )}
      style={faint ? undefined : { backgroundColor: color }}
    />
  )
}
