import { Icon } from "@/components/icons/icon"
import { Checkbox } from "@/components/ui/checkbox"
import { cn } from "@/lib/utils"

/**
 * One group's head in a grouped table (Figma GroupRow, `13:1423`): a
 * chevron that folds it, a box that selects every section in it ("some"
 * while part of it is selected), its name and how many sections and km.
 */
export function GroupRow({
  columns,
  label,
  meta,
  open,
  selected,
  onToggleOpen,
  onToggleSelected,
  rowIndex,
}: {
  /** How many columns the row spans. */
  columns: number
  /** The group's value, or Unknown. */
  label: string
  /** "14 sections · 212 km". */
  meta: string
  /** Whether its sections show. */
  open: boolean
  /** All, some or none of its sections selected. */
  selected: "all" | "some" | "none"
  onToggleOpen: () => void
  onToggleSelected: () => void
  /** Its place among every row of the table, drawn or not, for a screen reader. */
  rowIndex?: number
}) {
  return (
    <tr aria-rowindex={rowIndex}>
      <td
        colSpan={columns}
        className="sticky left-0 h-7 border-b border-border-subtle bg-band p-0"
      >
        <div className="flex h-7 items-center gap-2 px-2">
          <button
            type="button"
            aria-expanded={open}
            aria-label={`${open ? "Fold" : "Unfold"} ${label}`}
            onClick={onToggleOpen}
            className="flex size-4 items-center justify-center rounded-sm text-foreground hover:bg-hover focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <Icon
              name="chevron-down"
              className={cn(
                "size-3.5 transition-transform",
                !open && "-rotate-90"
              )}
            />
          </button>
          <Checkbox
            aria-label={`Select every section of ${label}`}
            checked={selected === "all"}
            indeterminate={selected === "some"}
            onCheckedChange={onToggleSelected}
          />
          <span className="type-label-strong text-strong-foreground">
            {label}
          </span>
          <span className="type-micro text-muted-foreground">{meta}</span>
        </div>
      </td>
    </tr>
  )
}
