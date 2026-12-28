import type { ReactNode } from "react"

import { Chip } from "@/components/chip"
import { Icon } from "@/components/icons/icon"
import { Button } from "@/components/ui/button"
import { formatCount } from "@/data/derive"

/**
 * The table's bar (Figma TableBar, `6:305`): "Sections", how many show of
 * how many there are, the left list's choice as a chip, then the actions
 * on the right in Figma's order: Filter, Group, Search, Columns, Close.
 * While "Waiting for review" is on it reads "Claims waiting" and their
 * count, with that filter as its chip (Figma `224:1508`, frame E).
 * With sections selected it counts them instead and offers Edit, which opens
 * the right panel on them, and Clear (`681:7169`).
 */
export function TableBar({
  title = "Sections",
  shown,
  total,
  chosen,
  onRemoveChosen,
  removeLabel,
  selected = 0,
  onEdit,
  onClear,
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
  onRemoveChosen: () => void
  /** What taking the chip off does, spoken; the left list's by default. */
  removeLabel?: string
  /** How many sections are selected, ticked here or picked on the map. */
  selected?: number
  /** Opens the right panel on the selection. */
  onEdit?: () => void
  /** Selects nothing. */
  onClear?: () => void
  /** The actions, right-aligned. */
  children?: ReactNode
}) {
  return (
    <div className="group/table-bar @container/table-bar flex h-table-head shrink-0 items-center gap-1.5 border-b pr-2 pl-3">
      <h2 className="sr-only shrink-0 type-body-strong text-strong-foreground @md/table-bar:not-sr-only">
        {title}
      </h2>
      <span className="shrink-0 type-label text-muted-foreground group-has-[input[type=search]]/table-bar:sr-only @md/table-bar:group-has-[input[type=search]]/table-bar:not-sr-only">
        {selected > 0
          ? `${formatCount(selected)} selected`
          : total === undefined
            ? formatCount(shown)
            : `${formatCount(shown)} of ${formatCount(total)}`}
      </span>
      {selected > 0 && (
        <>
          <span aria-hidden className="h-4 w-px shrink-0 bg-border" />
          <Button variant="ghost" onClick={onEdit}>
            <Icon name="pencil" />
            <span className="sr-only @lg/table-bar:not-sr-only">Edit</span>
          </Button>
          <Button variant="ghost" onClick={onClear}>
            Clear
          </Button>
        </>
      )}
      {chosen && selected === 0 && (
        <Chip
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
