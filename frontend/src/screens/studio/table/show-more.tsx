import { formatCount } from "@/data/derive"

/**
 * The last row of a long group (Figma ShowMore, `13:1449`): a group shows
 * three sections until this is pressed.
 */
export function ShowMore({
  columns,
  more,
  onShow,
  rowIndex,
}: {
  /** How many columns the row spans. */
  columns: number
  /** How many sections are not shown yet. */
  more: number
  onShow: () => void
  /** Its place among every row of the table, drawn or not, for a screen reader. */
  rowIndex?: number
}) {
  return (
    <tr aria-rowindex={rowIndex}>
      <td colSpan={columns} className="h-7 border-b border-border-subtle p-0">
        <button
          type="button"
          onClick={onShow}
          className="sticky left-0 h-7 rounded-sm pr-2 pl-[46px] type-label text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
        >
          Show {formatCount(more)} more
        </button>
      </td>
    </tr>
  )
}
