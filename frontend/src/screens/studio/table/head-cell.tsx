import { useRef, useState } from "react"

import { Icon } from "@/components/icons/icon"
import { ResizeHandle } from "@/components/resize-handle"
import { TypeBadge } from "@/components/type-badge"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"

import { ColumnMenu } from "./column-menu"

/** The narrowest and widest a person may make a column. */
export const COLUMN_MIN = 64
export const COLUMN_MAX = 480

/**
 * A column's head (Figma HeadCell, `6:320`): its type badge, its name and a
 * chevron that opens the column's menu. The name column is tinted (Key=yes);
 * a sorted column shows its sort arrow in blue in the chevron's place. Its
 * right edge drags (or takes the arrow keys) to make the column wider or
 * narrower; a name cut short shows whole on pointing or focus. A column
 * that is not an attribute says so in a small word after its name, and in
 * full on pointing (board M, `629:7803`). Without
 * `onSort` it only shows (a widget's table, Figma `119:22`): no chevron, no
 * menu, nothing to press.
 */
export function HeadCell({
  label,
  type,
  width,
  name = false,
  origin,
  sorted = false,
  onSort,
  onHide,
  onResize,
  onResetWidth,
}: {
  /** The fact's name. */
  label: string
  /** Text, or a number or year: the badge. */
  type: "text" | "number"
  /** Width in pixels; absent, the table lays the column out. */
  width?: number
  /** The name column, tinted. */
  name?: boolean
  /**
   * For a column that is not an attribute: a small word after its name
   * ("record", "link", "maps") and the sentence pointing at the head says.
   */
  origin?: { word: string; note: string }
  /** Which way the table sorts by this column, if it does. */
  sorted?: false | "asc" | "desc"
  /** Sorts by this column; `desc` is Z to A. Absent, the head only shows. */
  onSort?: (desc: boolean) => void
  /** Hides the column; absent for one that cannot be hidden. */
  onHide?: () => void
  /** A new width from the edge (needs `width`); absent, the column keeps its width. */
  onResize?: (width: number) => void
  /** Back to the column's own width (a double click, or Home on the edge). */
  onResetWidth?: () => void
}) {
  const nameRef = useRef<HTMLSpanElement>(null)
  const [whole, setWhole] = useState(false)
  // Only a name the cell cuts short needs saying again.
  const cut = () => {
    const el = nameRef.current
    return el !== null && el.scrollWidth > el.clientWidth
  }
  return (
    <th
      scope="col"
      style={{ width }}
      aria-sort={
        sorted === "asc"
          ? "ascending"
          : sorted === "desc"
            ? "descending"
            : undefined
      }
      className={cn(
        "relative h-table-head border-r border-b border-border-subtle p-0 text-left",
        name ? "bg-primary-subtle" : "bg-band"
      )}
    >
      {onSort ? null : (
        <div className="flex h-[calc(var(--spacing-table-head)-1px)] items-center gap-1.5 px-2">
          <TypeBadge type={type} />
          <span className="min-w-0 flex-1 truncate type-body-strong text-strong-foreground">
            {label}
          </span>
        </div>
      )}
      {onSort ? (
        <Tooltip
          open={whole}
          onOpenChange={(open) => setWhole(open && (cut() || !!origin))}
        >
          <ColumnMenu
            onSort={onSort}
            onHide={onHide}
            trigger={
              <TooltipTrigger
                render={
                  <button
                    type="button"
                    // The row's border is the cell's, so the button is a pixel short of it.
                    aria-description={origin?.note}
                    className="flex h-[calc(var(--spacing-table-head)-1px)] w-full items-center gap-1.5 px-2 outline-none hover:bg-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                  />
                }
              >
                <TypeBadge type={type} />
                <span className="flex min-w-0 flex-1 items-baseline gap-1.5 text-left">
                  <span
                    ref={nameRef}
                    className="min-w-0 truncate type-body-strong text-strong-foreground"
                  >
                    {label}
                  </span>
                  {origin && (
                    <span
                      aria-hidden
                      className="shrink-0 type-micro text-muted-foreground"
                    >
                      {origin.word}
                    </span>
                  )}
                </span>
                {sorted ? (
                  <Icon
                    name={sorted === "asc" ? "sort-asc" : "sort-desc"}
                    className="size-3.5 text-primary"
                  />
                ) : (
                  <Icon
                    name="chevron-down"
                    className="size-3.5 text-strong-foreground"
                  />
                )}
              </TooltipTrigger>
            }
          />
          <TooltipContent>
            {origin ? `${label}: ${origin.note}` : label}
          </TooltipContent>
        </Tooltip>
      ) : null}
      {onResize && (
        <ResizeHandle
          label={`${label} column width`}
          size={width ?? COLUMN_MIN}
          min={COLUMN_MIN}
          max={COLUMN_MAX}
          onResize={onResize}
          onReset={() => onResetWidth?.()}
        />
      )}
    </th>
  )
}
