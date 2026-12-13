import type { ReactNode } from "react"

/**
 * Rows of which any one is enough (Figma FilterGroup, `13:1301`): a band
 * headed "And any of these", its rows each led by "Or", and a way to add
 * one more.
 */
export function FilterGroup({
  children,
  add,
}: {
  /** The group's rows. */
  children: ReactNode
  /** What adds a row to the group: Add to the group, in a fact menu. */
  add: ReactNode
}) {
  return (
    <div
      role="group"
      aria-label="Any of these"
      className="flex flex-col gap-1 rounded-lg bg-band px-2 py-1.5"
    >
      <span className="type-label text-muted-foreground">And any of these</span>
      {children}
      <div>{add}</div>
    </div>
  )
}
