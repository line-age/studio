import { Fragment } from "react"

import { Chip } from "@/components/chip"
import { Icon } from "@/components/icons/icon"
import { IconButton } from "@/components/icon-button"
import { Button } from "@/components/ui/button"

/** One step of the trail after the network's name. */
export interface Crumb {
  label: string
  /** Goes back to this level. The last crumb is where the person is. */
  onClick?: () => void
}

/** A region the bar opens and closes. */
interface Toggle {
  on: boolean
  onToggle: () => void
}

/**
 * The bar above the map (Figma MapBar, `6:157`): the list's toggle, the
 * trail (the only trail on the screen), and the toggles of the table and
 * the right panel. What narrows the screen always shows here: the left
 * list's choice as a chip, whose cross alone takes it off, and "Filter · n"
 * while n filter rows are on, which opens the table with its filter open
 * (the owner, 2026-12-13). Neither goes when the table opens.
 */
export function MapBar({
  network,
  trail = [],
  onRoot,
  list,
  table,
  right,
  chosen,
  onAllSections,
  filters = 0,
  onFilter,
}: {
  /** The network's name: the trail's first step. */
  network: string
  /** What is clicked or selected, in from the network. */
  trail?: Crumb[]
  /** Back to the whole network: what the network's name does with a trail. */
  onRoot?: () => void
  list: Toggle
  table: Toggle
  right: Toggle
  /** The left list's choice, when it is not All sections. */
  chosen?: string | null
  /** Takes the choice off: the list goes back to All sections. */
  onAllSections?: () => void
  /** How many filter rows are on. */
  filters?: number
  /** Opens the table, if it is closed, with its filter open. */
  onFilter?: () => void
}) {
  return (
    <div
      role="group"
      aria-label="Map bar"
      className="flex h-9 shrink-0 items-center gap-1.5 border-b bg-background px-1.5"
    >
      <IconButton
        label="List"
        on={list.on}
        onClick={list.onToggle}
        className="size-6"
      >
        <Icon name="panel-left" className="size-4" />
      </IconButton>
      <nav aria-label="Trail" className="flex min-w-0 flex-1">
        <ol className="flex min-w-0 items-center gap-1.5">
          <li className="shrink-0">
            {trail.length > 0 && onRoot ? (
              <button
                type="button"
                onClick={onRoot}
                className="rounded-sm type-label text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                {network}
              </button>
            ) : (
              <span
                aria-current={trail.length === 0 ? "page" : undefined}
                className="type-label text-muted-foreground"
              >
                {network}
              </span>
            )}
          </li>
          {trail.map((crumb, i) => {
            const last = i === trail.length - 1
            return (
              <Fragment key={i}>
                <li
                  aria-hidden="true"
                  className="shrink-0 text-muted-foreground"
                >
                  <Icon name="chevron-right" className="size-3" />
                </li>
                <li className="min-w-0">
                  {last || !crumb.onClick ? (
                    <span
                      aria-current={last ? "page" : undefined}
                      className="block truncate type-label-strong text-strong-foreground"
                    >
                      {crumb.label}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={crumb.onClick}
                      className="block max-w-full truncate rounded-sm type-label text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
                    >
                      {crumb.label}
                    </button>
                  )}
                </li>
              </Fragment>
            )
          })}
        </ol>
      </nav>
      {chosen && (
        <Chip
          kind="filter"
          onRemove={onAllSections}
          removeLabel={`Show all sections, not only ${chosen}`}
          className="max-w-48 shrink"
        >
          {chosen}
        </Chip>
      )}
      {filters > 0 && (
        // On, as the table bar's Filter is while a filter is set: blue,
        // with the filter icon.
        <Button
          variant="ghost"
          size="xs"
          onClick={onFilter}
          className="text-primary hover:text-primary"
        >
          <Icon name="filter" />
          Filter · {filters}
        </Button>
      )}
      <IconButton
        label="Table"
        on={table.on}
        onClick={table.onToggle}
        className="size-6"
      >
        <Icon name="rows" className="size-4" />
      </IconButton>
      <IconButton
        label="Details"
        on={right.on}
        onClick={right.onToggle}
        className="size-6"
      >
        <Icon name="panel-right" className="size-4" />
      </IconButton>
    </div>
  )
}
