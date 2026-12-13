import type { ReactNode } from "react"

/**
 * Rows of which any one is enough (Figma FilterGroup, `20:1928`): a band
 * headed "And any of these", the lead "And" in the rows' own lead column
 * so the group's words line up with the facts; its first row led by "And",
 * every other by "Or". Only the Agent makes a group; a person can take its
 * rows off, not add to it.
 */
export function FilterGroup({
  children,
}: {
  /** The group's rows, each a FilterLine with its lead. */
  children: ReactNode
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
    </div>
  )
}
