import { Icon } from "@/components/icons/icon"
import { TypeBadge } from "@/components/type-badge"
import { cn } from "@/lib/utils"

import { ColumnMenu } from "./column-menu"

/**
 * A column's head (Figma HeadCell, `6:320`): its type badge, its name and a
 * chevron that opens the column's menu. The name column is tinted (Key=yes);
 * a sorted column shows its sort arrow in blue in the chevron's place.
 */
export function HeadCell({
  label,
  type,
  width,
  name = false,
  sorted = false,
  onSort,
  onHide,
}: {
  /** The fact's name. */
  label: string
  /** Text, or a number or year: the badge. */
  type: "text" | "number"
  /** Width in pixels. */
  width: number
  /** The name column, tinted. */
  name?: boolean
  /** Which way the table sorts by this column, if it does. */
  sorted?: false | "asc" | "desc"
  /** Sorts by this column; `desc` is Z to A. */
  onSort: (desc: boolean) => void
  /** Hides the column; absent for one that cannot be hidden. */
  onHide?: () => void
}) {
  return (
    <th
      scope="col"
      style={{ width }}
      aria-sort={
        sorted === "asc"
          ? "ascending"
          : sorted === "desc"
            ? "descending"
            : undefined
      }
      className={cn(
        "h-table-head border-r border-b border-border-subtle p-0 text-left",
        name ? "bg-primary-subtle" : "bg-band"
      )}
    >
      <ColumnMenu
        onSort={onSort}
        onHide={onHide}
        trigger={
          <button
            type="button"
            className="flex h-table-head w-full items-center gap-1.5 px-2 outline-none hover:bg-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
          >
            <TypeBadge type={type} />
            <span className="min-w-0 flex-1 truncate text-left type-body-strong text-strong-foreground">
              {label}
            </span>
            {sorted ? (
              <Icon
                name={sorted === "asc" ? "sort-asc" : "sort-desc"}
                className="size-3.5 text-primary"
              />
            ) : (
              <Icon
                name="chevron-down"
                className="size-3.5 text-strong-foreground"
              />
            )}
          </button>
        }
      />
    </th>
  )
}
