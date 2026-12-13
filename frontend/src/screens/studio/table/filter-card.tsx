import type { ReactNode } from "react"

import { emptyWords } from "@/components/empty-words"
import { Button } from "@/components/ui/button"
import { formatCount } from "@/data/derive"

/**
 * The filter, opened from the table's bar (Figma FilterCard, `13:1340`):
 * "Filter" and how many sections pass, Reset, the rows, then the ways to
 * add one. With no row it says what a filter does.
 */
export function FilterCard({
  shown,
  total,
  onReset,
  children,
  foot,
}: {
  /** How many sections pass every row. */
  shown: number
  /** How many the network has. */
  total: number
  /** Takes every row off and puts the left list back on All sections. */
  onReset?: () => void
  /** The rows; none for an empty card. */
  children?: ReactNode
  /** Add filter, Any of these, Ask the Agent. */
  foot: ReactNode
}) {
  const empty =
    !children || (Array.isArray(children) && children.every((c) => !c))
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <span className="type-body-strong text-strong-foreground">Filter</span>
        <span className="type-label text-muted-foreground">
          {formatCount(shown)} of {formatCount(total)} sections
        </span>
        <span className="flex-1" />
        {onReset && (
          <Button variant="ghost" size="xs" onClick={onReset}>
            Reset
          </Button>
        )}
      </div>
      {empty ? (
        <p className="type-label text-muted-foreground">
          {emptyWords.nothingYet("filters")} Add one to list only the sections
          that pass it.
        </p>
      ) : (
        <div className="flex flex-col gap-1">{children}</div>
      )}
      <div className="flex items-center gap-1 border-t border-border-subtle pt-2">
        {foot}
      </div>
    </div>
  )
}
