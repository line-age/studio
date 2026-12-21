import type { BlockOf } from "@/data/agent/widget-spec"

import { cn } from "@/lib/utils"

import { Cell } from "../../table/cell"
import { HeadCell } from "../../table/head-cell"
import { tableSums } from "../table-sums"

/** Rows a widget shows before it ends in "Show all" (Figma `115:1700`). */
const TABLE_ROWS_SHOWN = 8

/**
 * A short table (Figma `119:22`), built from the screen's own table parts so
 * it reads as a piece of the Table below the map: a HeadCell per column with
 * its type badge (only shown: no sort, no menu), the key column tinted, a Cell
 * per value with Unknown as its word, then the summary line (how many
 * groups, how many are Unknown, the sums of lengths and counts). Up to four
 * columns and eight rows; over eight, or when more were found than sent, it
 * ends in "Show all", which opens Studio's table. A chart's numbers (`groups`)
 * are shown whole, every row, as the chart shows them.
 *
 * A row whose sections the tool sent (`canPick`, by its first cell; Unknown
 * by its word) is picked as a bar is: a click anywhere on it, or its name's
 * button from the keyboard, selects them; pointing lights them on the map,
 * and the row picked keeps a quiet mark while they stay selected. Any other
 * row only shows.
 */
export function TableBlock({
  block,
  groups = false,
  onShowAll,
  canPick,
  onPick,
  onPoint,
  isPicked,
}: {
  block: BlockOf<"table">
  /**
   * The numbers behind a chart (the head's Table): each row is a group, and
   * every column after the first is an amount, summed.
   */
  groups?: boolean
  /** Opens the whole set in Studio's table. */
  onShowAll?: () => void
  /** Whether a row's sections were sent, by its key. */
  canPick?: (key: string) => boolean
  /** A row clicked, by its key. */
  onPick?: (key: string) => void
  /** A row pointed at or focused, by its key; null when left. */
  onPoint?: (keys: string[] | null) => void
  /** Whether a row's sections are the ones picked and still selected. */
  isPicked?: (keys: readonly string[]) => boolean
}) {
  // A row is known by its first cell, as `sets` names it; Unknown by its word.
  const keyOf = (row: readonly (string | null)[]) => row[0] ?? "Unknown"
  const pickable = (row: readonly (string | null)[]) =>
    onPick !== undefined && (canPick?.(keyOf(row)) ?? false)
  // A chart's numbers are read whole: the chart shows every one of them.
  const shown = groups ? block.rows : block.rows.slice(0, TABLE_ROWS_SHOWN)
  const total = Math.max(block.total ?? 0, block.rows.length)
  const { types, sums } = tableSums(block.columns, shown, groups)
  return (
    <div className="flex flex-col">
      <table className="w-full table-fixed border-collapse border-t border-border-subtle">
        <colgroup>
          {block.columns.map((_, c) => (
            <col
              key={c}
              className={
                c > 0 ? undefined : block.columns.length > 2 ? "w-2/5" : "w-1/2"
              }
            />
          ))}
        </colgroup>
        <thead>
          <tr>
            {block.columns.map((column, c) => (
              <HeadCell key={c} label={column} type={types[c]} name={c === 0} />
            ))}
          </tr>
        </thead>
        <tbody>
          {shown.map((row, r) => {
            if (!pickable(row)) {
              return (
                <tr key={r}>
                  {block.columns.map((_, c) => (
                    <Cell
                      key={c}
                      kind={c === 0 ? "name" : "text"}
                      value={row[c] ?? null}
                    />
                  ))}
                </tr>
              )
            }
            const key = keyOf(row)
            const pick = () => onPick?.(key)
            const marked = isPicked?.([key]) ?? false
            return (
              <tr
                key={r}
                aria-current={marked || undefined}
                className={cn(
                  "cursor-pointer hover:bg-hover",
                  marked && "bg-selected"
                )}
                // The name's button takes its own click; the rest of the row is
                // the same press for a pointer.
                onClick={(e) => {
                  const onButton =
                    e.target instanceof Element && e.target.closest("button")
                  if (!onButton) pick()
                }}
                onMouseEnter={() => onPoint?.([key])}
                onMouseLeave={() => onPoint?.(null)}
                onFocus={() => onPoint?.([key])}
                onBlur={() => onPoint?.(null)}
              >
                {block.columns.map((_, c) => (
                  <Cell
                    key={c}
                    kind={c === 0 ? "name" : "text"}
                    value={row[c] ?? null}
                    onClick={c === 0 ? pick : undefined}
                  />
                ))}
              </tr>
            )
          })}
        </tbody>
        <tfoot>
          <tr>
            {sums.map((sum, c) => (
              <td
                key={c}
                className="h-6 max-w-0 truncate px-2 type-micro text-muted-foreground"
              >
                {sum}
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
      {!groups && total > TABLE_ROWS_SHOWN && onShowAll ? (
        <button
          type="button"
          onClick={onShowAll}
          className="mx-2.5 mt-2 self-start rounded-sm type-label text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          Show all {total.toLocaleString("en-GB")}
        </button>
      ) : null}
    </div>
  )
}
