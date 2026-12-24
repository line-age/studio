import { useState, type ReactNode } from "react"

import { Icon } from "@/components/icons/icon"

/**
 * Heads a group of rows in Details and folds it (Figma GroupHead, `8:415`):
 * Section attributes, Its sections, On the map. Open at first.
 */
export function GroupHead({
  title,
  children,
}: {
  /** The group's name, as the person reads it. */
  title: string
  /** The group's rows. */
  children: ReactNode
}) {
  const [open, setOpen] = useState(true)
  return (
    <section aria-label={title} className="flex flex-col">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="mx-1 flex items-center rounded-md px-2 pt-2 pb-1.25 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset"
      >
        <span className="min-w-0 flex-1 truncate type-body-strong text-strong-foreground">
          {title}
        </span>
        <Icon
          name={open ? "chevron-down" : "chevron-right"}
          className="size-3.75 text-strong-foreground"
        />
      </button>
      {open && (
        <div className="flex flex-col gap-1 pt-0.75 pr-2 pb-2.5 pl-3">
          {children}
        </div>
      )}
    </section>
  )
}
