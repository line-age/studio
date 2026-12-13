import { useState, type ReactNode } from "react"

import { ResizeHandle } from "@/components/resize-handle"
import { cn } from "@/lib/utils"

import { keep, keptNumber } from "./kept"

const HEIGHT_KEY = "studio.table-height"
/** The bar, the head, two rows and the footer, about. */
const TABLE_MIN_HEIGHT = 160

/**
 * The table's drawer under the map (Figma Layout, `10:729`): 300 high at
 * first, and the person drags its top edge (or uses the arrow keys on it)
 * to make it taller or shorter, between `TABLE_MIN_HEIGHT` and `max`, the
 * most that leaves the map its least. The height is kept in this browser,
 * not in the link. With `fill`, a short window, the drawer takes the whole
 * centre and has no edge to drag.
 */
export function TableDrawer({
  max,
  fill = false,
  className,
  children,
}: {
  /** The tallest it may be: what the centre has beyond the map's least. */
  max: number
  /** Take the whole centre: the window has no room for map and table. */
  fill?: boolean
  className?: string
  children: ReactNode
}) {
  const [kept, setKept] = useState(() => keptNumber(HEIGHT_KEY))
  const own = ownHeight()
  const top = Math.max(TABLE_MIN_HEIGHT, max)
  const height = Math.min(top, Math.max(TABLE_MIN_HEIGHT, kept ?? own))
  const resize = (next: number | null) => {
    setKept(next)
    keep(HEIGHT_KEY, next)
  }
  return (
    <section
      aria-label="Table"
      data-tour="table"
      style={fill ? undefined : { height }}
      className={cn(
        "relative flex min-h-0 flex-col border-t bg-background",
        fill ? "flex-1" : "shrink-0",
        className
      )}
    >
      {!fill && (
        <ResizeHandle
          edge="top"
          label="Table height"
          size={height}
          min={TABLE_MIN_HEIGHT}
          max={top}
          onResize={resize}
          onReset={() => resize(null)}
          // Over the border line, half above it, so the bar's buttons keep their edge.
          className="-top-0.75"
        />
      )}
      {children}
    </section>
  )
}

/** The drawer's own height, from the layout token (300 in Figma). */
function ownHeight(): number {
  return (
    parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue(
        "--layout-table"
      )
    ) || 300
  )
}
