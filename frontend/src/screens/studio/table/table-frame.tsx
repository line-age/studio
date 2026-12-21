import type { ReactNode, Ref } from "react"

import { Icon } from "@/components/icons/icon"
import { IconButton } from "@/components/icon-button"

import { Filler } from "./cell"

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
  /** The rows. */
  children: ReactNode
}) {
  return (
    <div ref={roomRef} className="min-h-0 flex-1 overflow-auto">
      <table
        aria-label={label}
        className="table-fixed border-separate border-spacing-0"
        // Each column keeps at least its width; spread, they reach the edge.
        // Wider than the drawer, it scrolls.
        style={{
          width: `max(100%, ${32 + columns.reduce((sum, c) => sum + c.width, 0)}px)`,
        }}
      >
        <colgroup>
          <col style={{ width: 32 }} />
          {columns.map((c) => (
            <col key={c.id} style={{ width: c.width }} />
          ))}
          <col />
        </colgroup>
        <thead className="sticky top-0 z-10">
          <tr>
            <th
              scope="col"
              className="h-table-head w-8 border-r border-b border-border-subtle bg-band p-0"
            >
              <span className="sr-only">Row</span>
            </th>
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
