import type { BlockOf } from "@/data/agent/widget-spec"

import { Cell } from "../../table/cell"

/** Rows a widget shows before it ends in "Show all" (Figma `115:1700`). */
export const TABLE_ROWS_SHOWN = 8

/**
 * A short table (Figma `119:22`): the table's own cells, up to four columns
 * and eight rows, the first column naming the row. Unknown is the word.
 * Over eight rows, or when more were found than sent, it ends in "Show all",
 * which opens Studio's table.
 */
export function TableBlock({
  block,
  onShowAll,
}: {
  block: BlockOf<"table">
  /** Opens the whole set in Studio's table. */
  onShowAll?: () => void
}) {
  const shown = block.rows.slice(0, TABLE_ROWS_SHOWN)
  const total = Math.max(block.total ?? 0, block.rows.length)
  return (
    <div className="flex flex-col">
      <table className="w-full table-fixed border-collapse">
        <thead>
          <tr>
            {block.columns.map((column) => (
              <th
                key={column}
                scope="col"
                className="h-table-head border-b border-border-subtle bg-band px-2 text-left type-label-strong text-muted-foreground"
              >
                {column}
              </th>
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
