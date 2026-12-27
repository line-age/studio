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

interface MenuColumn {
  id: string
  label: string
  shown: boolean
  held: boolean
}

/**
 * The Columns button's menu: the columns some section of the network has a
 * value for, then those none has yet, each with a tick while it shows. Not
 * drawn in Figma; built from its MenuItem and Checkbox.
 */
export function ColumnsMenu({
  columns,
  onToggle,
}: {
  /**
   * Every column the table can show, in order: whether it shows, and whether
   * any section of the network has its value.
   */
  columns: readonly MenuColumn[]
  /** Shows or hides one column. */
  onToggle: (id: string, shown: boolean) => void
}) {
  const groups = [
    { label: "In this network", columns: columns.filter((c) => c.held) },
    {
      label: "No section has one yet",
      columns: columns.filter((c) => !c.held),
    },
  ].filter((group) => group.columns.length > 0)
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
        {groups.map((group) => (
          <DropdownMenuGroup key={group.label}>
            <DropdownMenuLabel>{group.label}</DropdownMenuLabel>
            {group.columns.map((column) => (
              <DropdownMenuCheckboxItem
                key={column.id}
                checked={column.shown}
                onCheckedChange={(shown) => onToggle(column.id, shown)}
              >
                {column.label}
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuGroup>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
