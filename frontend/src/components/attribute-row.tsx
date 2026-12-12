import type { ComponentProps, ReactNode } from "react"

import { Icon } from "@/components/icons/icon"
import { MoreButton } from "@/components/more-button"
import { StatusLabel } from "@/components/status-label"
import { WarningMark } from "@/components/warning-mark"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

/**
 * One claim of a section: label, then the cited value or Unknown, and the
 * warning icon when something about it needs checking. Trailing: a purple
 * badge when a proposal is waiting, and how many sources cite it. A long
 * value is cut; the marks never are. A value with a period that do not fit
 * on one line each take their own, and the row grows to two.
 * While the sources are being read (`sourcesLoading`) their place pulses;
 * the value is shown already.
 * A row reacts to the pointer only when a press opens something (`onOpen`):
 * one that opens nothing does not light up (plan 008, 2.5).
 */
export function AttributeRow({
  label,
  value,
  period,
  sources = 0,
  sourcesLoading = false,
  proposals = 0,
  notice,
  selected = false,
  onOpen,
  more,
  className,
  ...props
}: {
  label: ReactNode
  /** null is Unknown. */
  value: string | null
  /** When the value holds ("by 1931"), muted after it, never part of it. */
  period?: string
  sources?: number
  /** The sources are not read yet. */
  sourcesLoading?: boolean
  proposals?: number
  /** Why the value needs checking, in one sentence: shows the warning icon. */
  notice?: string
  selected?: boolean
  /** What a press opens (the fact window). Without it the row is still. */
  onOpen?: () => void
  /** Name of the ⋮ that opens the row's menu: "More for Diameter". */
  more?: string
} & Omit<ComponentProps<"div">, "children" | "onClick">) {
  // Unknown has no period.
  const shown = value === null ? undefined : period
  return (
    <div
      data-selected={selected || undefined}
      data-opens={onOpen ? true : undefined}
      onClick={onOpen}
      className={cn(
        "group/row flex min-h-8 cursor-default items-center gap-2 border-b border-border-subtle py-1 pr-3 pl-12.5 transition-colors duration-100 select-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-solid",
        selected
          ? "border-l-2 border-b-transparent border-l-primary bg-primary-subtle pl-12"
          : "data-opens:hover:bg-muted",
        className
      )}
      {...props}
    >
      <span
        className={cn(
          "w-18 shrink-0 truncate",
          selected ? "type-ui-xs-medium" : "type-ui-xs text-muted-foreground"
        )}
      >
        {label}
      </span>
      <span
        className={cn(
          "flex min-w-0 flex-1 items-center gap-x-1.5",
          shown !== undefined && "flex-wrap"
        )}
      >
        {value === null ? (
          <StatusLabel status="unknown" size="sm" />
        ) : (
          <span className="truncate type-ui-sm">{value}</span>
        )}
        {/* The period and the mark go to the next line together. */}
        {(shown !== undefined || notice !== undefined) && (
          <span
            className={cn(
              "flex items-center gap-1.5",
              shown === undefined ? "shrink-0" : "min-w-0"
            )}
          >
            {shown !== undefined && (
              // A period longer than the line breaks between its words.
              <span className="min-w-0 type-ui-xs text-pretty text-muted-foreground">
                {shown}
              </span>
            )}
            {notice !== undefined && <WarningMark why={notice} />}
          </span>
        )}
      </span>
      {proposals > 0 && (
        <Badge variant="ai">
          {proposals} {proposals === 1 ? "proposal" : "proposals"}
        </Badge>
      )}
      {sourcesLoading && value !== null && (
        <Skeleton className="h-3 w-6 shrink-0" aria-label="Reading sources" />
      )}
      {!sourcesLoading && sources > 0 && (
        <span className="flex shrink-0 items-center gap-1 type-ui-mono-xs text-muted-foreground">
          <Icon name="source" className="size-3.5" />
          <span className="sr-only">Cited by</span>
          {sources}
          <span className="sr-only">
            {sources === 1 ? "source" : "sources"}
          </span>
        </span>
      )}
      {more && <MoreButton label={more} />}
    </div>
  )
}
