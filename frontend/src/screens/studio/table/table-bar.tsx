import type { ReactNode } from "react"

import { Chip } from "@/components/chip"
import { formatCount } from "@/data/derive"

/**
 * The table's bar (Figma TableBar, `6:305`): "Sections", how many show of
 * how many there are, the left list's choice as a chip, then the actions
 * on the right in Figma's order: Filter, Group, Search, Columns, Close.
 * While "Waiting for review" is on it reads "Claims waiting" and their
 * count, with that filter as its chip (Figma `224:1508`, frame E).
 */
export function TableBar({
  title = "Sections",
  shown,
  total,
  chosen,
  onRemoveChosen,
  removeLabel,
  children,
}: {
  /** What the rows are: "Sections", "Claims waiting". */
  title?: string
  /** How many rows the table lists now. */
  shown: number
  /** How many the network has; none when the rows are not sections. */
  total?: number
  /** The left list's choice in words ("Pipeline is ..."); none on All sections. */
  chosen?: string | null
  /** Takes the choice off: the list goes back to All sections. */
  onRemoveChosen?: () => void
  /** What taking the chip off does, spoken; the left list's by default. */
  removeLabel?: string
  /** The actions, right-aligned. */
  children?: ReactNode
}) {
  return (
    <div className="group/table-bar @container/table-bar flex h-table-head shrink-0 items-center gap-1.5 border-b pr-2 pl-3">
      <h2 className="sr-only shrink-0 type-body-strong text-strong-foreground @md/table-bar:not-sr-only">
        {title}
      </h2>
      <span className="shrink-0 type-label text-muted-foreground group-has-[input[type=search]]/table-bar:sr-only @md/table-bar:group-has-[input[type=search]]/table-bar:not-sr-only">
        {total === undefined
          ? formatCount(shown)
          : `${formatCount(shown)} of ${formatCount(total)}`}
      </span>
      {chosen && (
        <Chip
          kind="filter"
          onRemove={onRemoveChosen}
          removeLabel={removeLabel ?? `Show all sections, not only ${chosen}`}
          className="min-w-0 shrink"
        >
          {chosen}
        </Chip>
      )}
      <div className="min-w-0 flex-1" />
      <div className="flex min-w-0 items-center gap-1.5">{children}</div>
    </div>
  )
}
