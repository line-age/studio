import { formatCount } from "@/data/derive"

/**
 * The last row of a long group (Figma ShowMore, `13:1449`): a group shows
 * three sections until this is pressed.
 */
export function ShowMore({
  columns,
  more,
  onShow,
}: {
  /** How many columns the row spans. */
  columns: number
  /** How many sections are not shown yet. */
  more: number
  onShow: () => void
}) {
  return (
    <tr>
      <td colSpan={columns} className="h-7 border-b border-border-subtle p-0">
        <button
          type="button"
          onClick={onShow}
          className="sticky left-0 h-7 pl-[46px] type-label text-primary hover:underline focus-visible:underline focus-visible:outline-none"
        >
          Show {formatCount(more)} more
        </button>
      </td>
    </tr>
  )
}
