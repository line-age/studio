import { StatusWord } from "@/components/status-word"
import { formatCount, plural } from "@/data/derive"

/** One column's summary: words, how many are Unknown, or nothing. */
export type ColumnSum =
  | { id: string; text: string | null }
  | {
      id: string
      /** The fact's name, for the button's spoken name. */
      fact: string
      /** What no value says, where that is not Unknown. */
      none?: string
      /** How many of the sections shown are Unknown on it. */
      unknown: number
      /** Adds the filter row "<fact> is Unknown". */
      onShowUnknown: () => void
    }

/**
 * The table's footer (Figma TableFooter, `6:410`): one figure per column a
 * person can act on. How many sections, once under Section; under a fact,
 * how many are Unknown, which a click narrows the table to; under First and
 * Last seen the range of years; under Length the length in all. Nothing
 * under Code, and nothing under a fact where none is Unknown.
 */
export function TableFooter({
  sums,
  rowIndex,
}: {
  /** One per shown column, in order. */
  sums: readonly ColumnSum[]
  /** Its place among every row of the table, drawn or not, for a screen reader. */
  rowIndex?: number
}) {
  return (
    <tfoot className="sticky bottom-0 z-10 bg-background">
      <tr aria-rowindex={rowIndex}>
        {/* The row number's column and Zoom to have no summary. */}
        <td className="h-6.25 border-t border-r border-b border-t-border border-r-border-subtle border-b-border" />
        <td className="h-6.25 border-t border-r border-b border-t-border border-r-border-subtle border-b-border" />
        {sums.map((sum) => (
          <td
            key={sum.id}
            className="h-6.25 max-w-0 truncate border-t border-r border-b border-t-border border-r-border-subtle border-b-border px-2 type-micro text-muted-foreground"
          >
            {"text" in sum ? (
              sum.text
            ) : sum.unknown > 0 ? (
              <button
                type="button"
                onClick={sum.onShowUnknown}
                className="block max-w-full truncate rounded-sm text-left outline-none hover:text-strong-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
              >
                {formatCount(sum.unknown)}{" "}
                {sum.none ? (
                  sum.none.toLocaleLowerCase()
                ) : (
                  <StatusWord kind="unknown" className="type-micro" />
                )}
                {/* The visible words first, then what a click does. */}
                <span className="sr-only">
                  , show only the {plural(sum.unknown, "section")}{" "}
                  {sum.none
                    ? sum.none.toLocaleLowerCase()
                    : `whose ${sum.fact} is Unknown`}
                </span>
              </button>
            ) : null}
          </td>
        ))}
        {/* Under the filler column: the line goes on to the edge. */}
        <td
          aria-hidden
          className="h-6.25 border-t border-b border-t-border border-b-border"
        />
      </tr>
    </tfoot>
  )
}
