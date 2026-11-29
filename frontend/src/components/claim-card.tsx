import type { ComponentProps, ReactNode } from "react"

import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"

/** One line of a claim card: a label and what it says. */
export interface ClaimDetail {
  label: string
  value: ReactNode
}

/**
 * One claim in the fact window (Figma section 30, `ClaimCard`, `573:25020`):
 * the value, then its period and who found, accepted or set it, then its
 * sources inside the same card. A proposed claim carries the purple word;
 * an accepted one none, its group heading says it.
 */
export function ClaimCard({
  value,
  mark,
  proposed = false,
  details,
  sourcesLabel,
  children,
  className,
  ...props
}: Omit<ComponentProps<"li">, "children"> & {
  /** The claim's value as words. */
  value: string
  /** Something to check about it, shown right after the value (the warning icon). */
  mark?: ReactNode
  /** Waiting for a person: the purple "Proposed". */
  proposed?: boolean
  /** Period, who found it, who accepted or set it, in that order. */
  details: readonly ClaimDetail[]
  /** "1 source", "2 sources", or what stands in for none. */
  sourcesLabel: string
  /** Its sources, one SourceCard each. */
  children?: ReactNode
}) {
  return (
    <li
      aria-label={value}
      className={cn(
        "flex min-w-0 flex-col rounded-lg border bg-card",
        className
      )}
      {...props}
    >
      <div className="flex flex-col gap-2 p-3">
        <div className="flex items-start justify-between gap-2">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="type-ui-sm-semibold break-words">{value}</span>
            {mark}
          </span>
          {proposed && <Badge variant="ai">Proposed</Badge>}
        </div>
        {details.length > 0 && (
          <dl className="grid grid-cols-[84px_1fr] gap-x-2 gap-y-1">
            {details.map((detail) => (
              <div key={detail.label} className="contents">
                <dt className="type-ui-xs text-muted-foreground">
                  {detail.label}
                </dt>
                <dd className="min-w-0 type-ui-xs break-words">
                  {detail.value}
                </dd>
              </div>
            ))}
          </dl>
        )}
      </div>
      <div className="flex flex-col border-t">
        <span
          className={cn(
            "px-3 pt-2.5 type-ui-xs text-muted-foreground",
            children === undefined && "pb-2.5"
          )}
        >
          {sourcesLabel}
        </span>
        {children !== undefined && (
          <ul
            aria-label="Sources"
            className="flex flex-col divide-y divide-border-subtle [&>li]:rounded-none [&>li]:border-0 [&>li]:bg-transparent"
          >
            {children}
          </ul>
        )}
      </div>
    </li>
  )
}
