import type { ReactNode } from "react"

/**
 * Rows of which any one is enough (Figma FilterGroup, `20:1928`): a band
 * headed "And any of these", the lead "And" in the rows' own lead column
 * so the group's words line up with the facts; its first row led by "And",
 * every other by "Or"; then Add to the group, under the facts.
 */
export function FilterGroup({
  children,
  add,
}: {
  /** The group's rows, each a FilterLine with its lead. */
  children: ReactNode
  /** What adds a row to the group: Add to the group, in a fact menu. */
  add: ReactNode
}) {
  return (
    <div
      role="group"
      aria-label="Any of these"
      className="flex flex-col gap-1 rounded-lg bg-band py-1.5 pr-1.5 pl-2"
    >
      <div className="flex h-control-xs items-center gap-1.5">
        <span className="w-11 shrink-0 type-label text-muted-foreground">
          And
        </span>
        <span className="type-label-strong text-strong-foreground">
          any of these
        </span>
      </div>
      {children}
      {/* Under the facts: the lead column and the gap after it. */}
      <div className="pl-12.5">{add}</div>
    </div>
  )
}
