import type { ReactNode } from "react"

import { Chip } from "@/components/chip"
import { formatCount } from "@/data/derive"

/**
 * The table's bar (Figma TableBar, `6:305`): "Sections", how many show of
 * how many there are, the left list's choice as a chip, then the actions
 * on the right in Figma's order: Filter, Group, Search, Columns, Close.
 */
export function TableBar({
  shown,
  total,
  chosen,
  onRemoveChosen,
  children,
}: {
  /** How many sections the table lists now. */
  shown: number
  /** How many the network has. */
  total: number
  /** The left list's choice in words ("Pipeline is ..."); none on All sections. */
  chosen?: string | null
  /** Takes the choice off: the list goes back to All sections. */
  onRemoveChosen?: () => void
  /** The actions, right-aligned. */
  children?: ReactNode
}) {
  return (
    <div className="flex h-table-head shrink-0 items-center gap-1.5 border-b pr-2 pl-3">
      <h2 className="shrink-0 type-body-strong text-strong-foreground">
        Sections
      </h2>
      <span className="shrink-0 type-label text-muted-foreground">
        {formatCount(shown)} of {formatCount(total)}
      </span>
      {chosen && (
        <Chip
          kind="filter"
          onRemove={onRemoveChosen}
          removeLabel={`Show all sections, not only ${chosen}`}
          className="min-w-0 shrink"
        >
          {chosen}
        </Chip>
      )}
      <div className="min-w-0 flex-1" />
      <div className="flex shrink-0 items-center gap-1.5">{children}</div>
    </div>
  )
}
