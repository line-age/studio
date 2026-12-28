import { useState, type ReactNode } from "react"

import { ResizeHandle } from "@/components/resize-handle"
import { Collapsible, CollapsibleContent } from "@/components/ui/collapsible"
import { cn } from "@/lib/utils"

import { keep, keptNumber } from "./kept"

const HEIGHT_KEY = "studio.table-height"
/** The bar, the head, two rows and the footer, about. */
const TABLE_MIN_HEIGHT = 160

/**
 * The table's drawer under the map: 300 high at
 * first, and the person drags its top edge (or uses the arrow keys on it)
 * to make it taller or shorter, between `TABLE_MIN_HEIGHT` and `max`, the
 * most that leaves the map its least. The height is kept in this browser,
 * not in the link. With `fill`, a short window, the drawer takes the whole
 * centre and has no edge to drag.
 *
 * It slides up from the foot and back down; the map takes its new size at once,
 * both ways.
 * With `fill` it is simply there. Its content goes once it is down.
 */
export function TableDrawer({
  open,
  max,
  fill = false,
  className,
  children,
}: {
  /** The table is asked for. */
  open: boolean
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
  const drawer = (
    <section
      aria-label="Table"
      data-tour="table"
      data-glide="hold"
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
  return (
    <Collapsible
      open={open}
      className={cn(
        fill && open && "flex min-h-0 flex-1 flex-col",
        // Clipped below, where it slides, but not at the drag edge, which
        // stands half above the border. What it uncovers is the map's ground.
        !fill &&
          "shrink-0 overflow-clip bg-map-basemap [overflow-clip-margin:4px] group-data-sliding/regions:overflow-visible",
        // On its way out it lies over the map, which has its full size already.
        !fill &&
          "has-[>[data-ending-style]]:absolute has-[>[data-ending-style]]:inset-x-0 has-[>[data-ending-style]]:bottom-0 has-[>[data-ending-style]]:z-20 has-[>[data-ending-style]]:bg-transparent"
      )}
    >
      <CollapsibleContent
        className={
          fill
            ? "flex min-h-0 flex-1 flex-col"
            : // Slid, not grown: a transform runs on while the rows are drawn,
              // and the map takes its new size once, not on every frame.
              "transition-transform duration-200 data-ending-style:translate-y-full data-starting-style:translate-y-full motion-reduce:transition-none"
        }
      >
        {drawer}
      </CollapsibleContent>
    </Collapsible>
  )
}

/** The drawer's own height, from the layout token. */
function ownHeight(): number {
  return (
    parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue(
        "--layout-table"
      )
    ) || 300
  )
}
