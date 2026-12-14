import type { BlockOf } from "@/data/agent/widget-spec"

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
 * ends in "Show all", which opens Studio's table.
 */
export function TableBlock({
  block,
  groups = false,
  onShowAll,
}: {
  block: BlockOf<"table">
  /**
   * The numbers behind a chart (the head's Table): each row is a group, and
   * every column after the first is an amount, summed.
   */
  groups?: boolean
  /** Opens the whole set in Studio's table. */
  onShowAll?: () => void
}) {
  const shown = block.rows.slice(0, TABLE_ROWS_SHOWN)
  const total = Math.max(block.total ?? 0, block.rows.length)
  const { types, sums } = tableSums(block.columns, shown, groups)
  return (
    <div className="flex flex-col">
      <table className="w-full table-fixed border-collapse border-t border-border-subtle">
        <colgroup>
          {block.columns.map((column, c) => (
            <col
              key={column}
              className={
                c > 0 ? undefined : block.columns.length > 2 ? "w-2/5" : "w-1/2"
              }
            />
          ))}
        </colgroup>
        <thead>
          <tr>
            {block.columns.map((column, c) => (
              <HeadCell
                key={column}
                label={column}
                type={types[c]}
                name={c === 0}
              />
            ))}
          </tr>
        </thead>
        <tbody>
          {shown.map((row, r) => (
            <tr key={r}>
              {block.columns.map((column, c) => (
                <Cell
                  key={column}
                  kind={c === 0 ? "name" : "text"}
                  value={row[c] ?? null}
                />
              ))}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            {sums.map((sum, c) => (
              <td
                key={block.columns[c]}
                className="h-6 max-w-0 truncate px-2 type-micro text-muted-foreground"
              >
                {sum}
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
      {total > TABLE_ROWS_SHOWN && onShowAll ? (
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
