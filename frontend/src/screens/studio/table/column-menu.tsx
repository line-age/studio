import type { ReactElement } from "react"

import { Icon } from "@/components/icons/icon"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

/**
 * A column's menu (Figma ColumnMenu, `6:493`): Sort A to Z, Sort Z to A,
 * Hide column, and nothing else. The columns are facts, so there is no
 * Edit or Delete column.
 */
export function ColumnMenu({
  trigger,
  onSort,
  onHide,
}: {
  /** What opens it: the column's head. */
  trigger: ReactElement
  /** Sorts by this column; `desc` is Z to A. */
  onSort: (desc: boolean) => void
  /** Hides the column; absent for one that cannot be hidden. */
  onHide?: () => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={trigger} />
      <DropdownMenuContent align="end" className="w-55">
        <DropdownMenuItem onClick={() => onSort(false)}>
          <Icon name="sort-asc" />
          Sort A to Z
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => onSort(true)}>
          <Icon name="sort-desc" />
          Sort Z to A
        </DropdownMenuItem>
        {onHide && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={onHide}>
              <Icon name="eye-off" />
              Hide column
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
