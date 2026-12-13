import type { ReactElement, ReactNode } from "react"

import { StatusWord } from "@/components/status-word"
import { cn } from "@/lib/utils"

/**
 * One cell of the table (Figma Cell, `6:336`), 30 high. A value in the
 * text colour; Unknown as the orange word, never a blank; the row's number
 * small and muted; the section's name in medium, a button that goes to it.
 * A proposal waiting shows "Proposed" after the value. `children` takes the
 * place of the value, for a cell being edited.
 */
export function Cell({
  kind = "text",
  value,
  proposals = 0,
  onClick,
  label,
  hint,
  editing = false,
  wrap,
  children,
}: {
  /** What the cell holds: a value, the name, or the row's number. */
  kind?: "text" | "name" | "index"
  /** The value; null is Unknown. */
  value: string | null
  /** Proposals waiting on this fact. */
  proposals?: number
  /** The name's click, or a value's (to edit it). */
  onClick?: () => void
  /** The button's spoken name, where it says more than the value. */
  label?: string
  /** Said after the value to a screen reader: what a click does. */
  hint?: string
  /** Edited where it is: a blue outline round it. */
  editing?: boolean
  /** Puts the cell's button inside a menu or popover as its trigger. */
  wrap?: (button: ReactElement) => ReactNode
  children?: ReactNode
}) {
  const shown =
    value === null ? (
      <StatusWord kind="unknown" className="type-body-strong" />
    ) : (
      <span
        className={cn(
          "min-w-0 truncate",
          kind === "name"
            ? "type-body-strong text-strong-foreground"
            : kind === "index"
              ? "type-micro text-muted-foreground"
              : "type-body text-strong-foreground"
        )}
      >
        {value}
      </span>
    )
  const inner = (
    <>
      {shown}
      {proposals > 0 && (
        <StatusWord kind="proposed" className="ml-auto shrink-0 pl-1.5" />
      )}
    </>
  )
  return (
    <td
      className={cn(
        "h-table-row max-w-0 border-r border-b border-border-subtle p-0",
        editing && "outline outline-1 -outline-offset-1 outline-primary"
      )}
    >
      {children ??
        (onClick || wrap ? (
          (wrap ?? ((b: ReactElement) => b))(
            <button
              type="button"
              onClick={onClick}
              aria-label={label}
              className="flex h-table-row w-full items-center px-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
            >
              {inner}
              {hint && <span className="sr-only">{hint}</span>}
            </button>
          )
        ) : (
          <div className="flex h-table-row items-center px-2">{inner}</div>
        ))}
    </td>
  )
}
