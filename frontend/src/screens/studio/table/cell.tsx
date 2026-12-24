import type { ReactElement, ReactNode } from "react"

import { StatusWord } from "@/components/status-word"
import { cn } from "@/lib/utils"

/**
 * One cell of the table (Figma Cell, `6:336`), 30 high with its bottom
 * line (the button inside is a pixel short of it). A value in the
 * text colour; Unknown as the orange word, never a blank; the row's number
 * small and muted; the section's name in medium, a button that goes to it.
 * A proposal waiting shows "Proposed" after the value. `children` takes the
 * place of the value, for a cell being edited.
 */
export function Cell({
  kind = "text",
  value,
  none,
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
  /** What no value says, where that is not Unknown. */
  none?: string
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
    value === null && none ? (
      <span className="min-w-0 truncate type-body text-muted-foreground">
        {none}
      </span>
    ) : value === null ? (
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
              className="flex h-[calc(var(--spacing-table-row)-1px)] w-full items-center px-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
            >
              {inner}
              {hint && <span className="sr-only">{hint}</span>}
            </button>
          )
        ) : (
          <div className="flex h-[calc(var(--spacing-table-row)-1px)] items-center px-2">
            {inner}
          </div>
        ))}
    </td>
  )
}

/**
 * The cell of the filler column after the last: empty, drawn as its row
 * is (the band in the head, the line under a row), and not read out.
 */
export function Filler({ head = false }: { head?: boolean }) {
  return (
    <td
      aria-hidden
      className={cn(
        "border-b border-border-subtle p-0",
        head && "h-table-head bg-band"
      )}
    />
  )
}
