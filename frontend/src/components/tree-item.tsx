import type { ComponentProps, ReactNode } from "react"

import { CheckMark } from "@/components/check-mark"
import { Disclosure } from "@/components/disclosure"
import { MoreButton } from "@/components/more-button"
import { cn } from "@/lib/utils"

/**
 * One section in the tree on the right. Open it to list its claims as
 * AttributeRows. The right side shows how many claims are cited, or the
 * Unknown count in words.
 */
export function TreeItem({
  name,
  code,
  trailing,
  expanded,
  selected = false,
  checked = selected,
  menuTarget = false,
  onToggle,
  toggleLabel,
  onCheck,
  checkLabel,
  more,
  className,
  ...props
}: {
  name: ReactNode
  code: ReactNode
  trailing: ReactNode
  expanded: boolean
  /** The row in focus, drawn with the selected background. */
  selected?: boolean
  /** Ticked: part of the selection. Several rows can be. */
  checked?: boolean
  /** What an open right-click menu acts on; shown while it is open. */
  menuTarget?: boolean
  onToggle: () => void
  /** The chevron's name, as the group it opens is named: "Claims of Alder to Birch". */
  toggleLabel: string
  /** Makes the box clickable on its own. */
  onCheck?: () => void
  /** Accessible name of the box, for example "Select Ash to Birch". */
  checkLabel?: string
  /** Name of the ⋮ that opens the row's menu: "More for Ash to Birch". */
  more?: string
} & Omit<ComponentProps<"div">, "children">) {
  return (
    <div
      data-selected={selected || undefined}
      data-menu-target={menuTarget || undefined}
      className={cn(
        "group/row flex h-8 cursor-default items-center gap-2 border-b border-border-subtle px-3 transition-colors duration-100 select-none [contain-intrinsic-size:auto_32px] [content-visibility:auto] focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none focus-visible:ring-inset",
        // Muted words turn strong on a fill, to stay at AA (plan 008, 4.1).
        selected
          ? "bg-selected [--muted-foreground:var(--strong-foreground)]"
          : menuTarget
            ? "bg-accent [--muted-foreground:var(--strong-foreground)]"
            : "hover:bg-muted",
        className
      )}
      {...props}
    >
      <Disclosure expanded={expanded} onToggle={onToggle} label={toggleLabel} />
      <CheckMark
        value={checked ? "checked" : "unchecked"}
        label={checkLabel}
        onChange={onCheck}
      />
      <span
        // A name cut short can still be read in full.
        title={typeof name === "string" ? name : undefined}
        className="truncate type-ui-sm"
      >
        {name}
      </span>
      <span className="shrink-0 type-ui-mono-xs text-muted-foreground">
        {code}
      </span>
      {/* Progress reads as it does in the list: "2/3 cited". */}
      <span className="ml-auto flex shrink-0 items-center type-ui-xs whitespace-nowrap text-muted-foreground tabular-nums">
        {trailing}
      </span>
      {more && <MoreButton label={more} />}
    </div>
  )
}
