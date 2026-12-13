import { Icon } from "@/components/icons/icon"
import { IconButton } from "@/components/icon-button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

/**
 * The Columns button's menu: every column with a tick for the ones shown.
 * Not drawn in Figma; built from its MenuItem and Checkbox. Unticking hides
 * a column, ticking brings it back.
 */
export function ColumnsMenu({
  columns,
  onToggle,
}: {
  /** Every column the table can show, in order, and whether it shows. */
  columns: readonly { id: string; label: string; shown: boolean }[]
  /** Shows or hides one column. */
  onToggle: (id: string, shown: boolean) => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <IconButton label="Columns" className="size-6">
            <Icon name="columns" className="size-4" />
          </IconButton>
        }
      />
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Columns shown</DropdownMenuLabel>
          {columns.map((column) => (
            <DropdownMenuCheckboxItem
              key={column.id}
              checked={column.shown}
              onCheckedChange={(shown) => onToggle(column.id, shown)}
            >
              {column.label}
            </DropdownMenuCheckboxItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
