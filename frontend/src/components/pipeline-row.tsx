import type { ComponentProps, ReactNode } from "react"

import { Icon } from "@/components/icons/icon"
import { ColourSwatch } from "@/components/colour-swatch"
import { cn } from "@/lib/utils"

/**
 * One pipeline in the left list (Figma PipelineRow, `4:172`): a line in its
 * map colour, its name, its section count. Pointing at it, or focus in it,
 * puts its actions in the count's place; they stay while its menu is open. Hidden on the map, it keeps a
 * crossed eye and a grey name, and stays in the list. No sections under it.
 */
export function PipelineRow({
  name,
  count,
  current = false,
  hidden = false,
  colour,
  actions,
  className,
  ...props
}: Omit<ComponentProps<"button">, "children" | "name"> & {
  /** Its name, or the Unknown mark when no source names it. */
  name: ReactNode
  /** How many sections it holds. */
  count: number
  /** It is the set the centre shows. */
  current?: boolean
  /** Its lines are hidden on the map. */
  hidden?: boolean
  /** Its colour on the map, when the map colours by pipeline. */
  colour?: string
  /** Zoom to, Hide on map and the menu, shown on pointing or focus. */
  actions?: ReactNode
}) {
  return (
    <div
      className={cn(
        "group/row flex h-7 items-center gap-1.5 rounded-lg pr-1.75 hover:bg-hover has-aria-expanded:bg-hover",
        current && "bg-primary-subtle hover:bg-primary-subtle"
      )}
    >
      <button
        type="button"
        aria-current={current || undefined}
        className={cn(
          "flex h-full min-w-0 flex-1 items-center gap-1.5 rounded-lg pl-1.25 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
          className
        )}
        {...props}
      >
        <span
          aria-hidden="true"
          className="flex h-2.5 w-4 shrink-0 items-center"
        >
          {colour ? (
            <ColourSwatch color={colour} faint={hidden} />
          ) : (
            <span
              className={cn(
                "h-0.5 w-4 rounded-xs",
                hidden ? "bg-off-foreground" : "bg-foreground"
              )}
            />
          )}
        </span>
        <span
          className={cn(
            "min-w-0 flex-1 truncate",
            current ? "type-label-strong text-strong-foreground" : "type-label",
            hidden ? "text-off-foreground" : !current && "text-foreground"
          )}
        >
          {name}
        </span>
      </button>
      {hidden && (
        <span
          role="img"
          aria-label="Hidden on the map"
          className="shrink-0 text-muted-foreground group-focus-within/row:hidden group-hover/row:hidden group-has-aria-expanded/row:hidden"
        >
          <Icon name="eye-off" className="size-3.75" />
        </span>
      )}
      <span className="shrink-0 type-meta text-muted-foreground group-focus-within/row:hidden group-hover/row:hidden group-has-aria-expanded/row:hidden">
        {count}
      </span>
      {actions && (
        <span className="hidden shrink-0 items-center group-focus-within/row:flex group-hover/row:flex group-has-aria-expanded/row:flex">
          {actions}
        </span>
      )}
    </div>
  )
}
