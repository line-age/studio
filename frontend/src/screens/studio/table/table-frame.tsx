import type { ReactNode, Ref } from "react"

import { Icon } from "@/components/icons/icon"
import { IconButton } from "@/components/icon-button"

import { Filler } from "./cell"
import { leadWidth, NUMBER_WIDTH, ZOOM_WIDTH } from "./lead-columns"

/**
 * A table under the map (Figma Table, `6:686`): the row's number column, then
 * the columns at their widths, spread to the drawer's edge or scrolled past
 * it; the head sticks to the top, a filler column takes any pixel left, and
 * the footer follows the last row (the owner, 2026-12-13).
 */
export function TableFrame({
  columns,
  head,
  footer,
  label,
  roomRef,
  rowCount,
  zoom = false,
  children,
}: {
  /** Each column's id and width, in order. */
  columns: readonly { id: string; width: number }[]
  /** The head's cells, one per column. */
  head: ReactNode
  /** The footer under the rows, when there is one. */
  footer?: ReactNode
  /** The table's spoken name. */
  label?: string
  /** Measures the room the drawer gives the columns. */
  roomRef?: Ref<HTMLDivElement>
  /**
   * Every row the table has, head and footer included, when only those in
   * view are drawn: a screen reader then says how many there are.
   */
  rowCount?: number
  /** Its rows start with a Zoom to button, in a column of its own. */
  zoom?: boolean
  /** The rows. */
  children: ReactNode
}) {
  return (
    <div
      ref={roomRef}
      data-slot="table-scroller"
      className="min-h-0 flex-1 overflow-auto"
    >
      <table
        aria-label={label}
        aria-rowcount={rowCount}
        className="table-fixed border-separate border-spacing-0"
        // Each column keeps at least its width; spread, they reach the edge.
        // Wider than the drawer, it scrolls.
        style={{
          width: `max(100%, ${leadWidth(zoom) + columns.reduce((sum, c) => sum + c.width, 0)}px)`,
        }}
      >
        <colgroup>
          <col style={{ width: NUMBER_WIDTH }} />
          {zoom && <col style={{ width: ZOOM_WIDTH }} />}
          {columns.map((c) => (
            <col key={c.id} style={{ width: c.width }} />
          ))}
          <col />
        </colgroup>
        <thead className="sticky top-0 z-10">
          <tr aria-rowindex={rowCount === undefined ? undefined : 1}>
            <th
              scope="col"
              className="h-table-head w-8 border-r border-b border-border-subtle bg-band p-0"
            >
              <span className="sr-only">Row</span>
            </th>
            {zoom && (
              <th
                scope="col"
                className="h-table-head border-r border-b border-border-subtle bg-band p-0"
              >
                <span className="sr-only">Zoom to</span>
              </th>
            )}
            {head}
            <Filler head />
          </tr>
        </thead>
        <tbody>{children}</tbody>
        {footer}
      </table>
    </div>
  )
}

/** The table bar's Close. */
export function CloseTable({ onClose }: { onClose: () => void }) {
  return (
    <IconButton label="Close the table" onClick={onClose} className="size-6">
      <Icon name="close" className="size-4" />
    </IconButton>
  )
}
