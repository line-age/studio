import { RemoveButton } from "@/components/remove-button"
import { cn } from "@/lib/utils"

import { LINE_ARRIVES } from "./line-arrives"

/**
 * A filter set outside the table's rows (by the chat, or a link), as one
 * line of the table's filter: its chip's words, not edited here, only taken
 * off. Drawn as the left list's choice is, so a filter in force is never
 * out of sight where a person looks for filters.
 */
export function SetFilterLine({
  lead,
  arrives = false,
  label,
  hint,
  onRemove,
}: {
  /** "Where" for the first line, "And" after. */
  lead: string
  /** Added while the filter is open: it comes in, where the others stand. */
  arrives?: boolean
  /** The filter as its chip reads: "First shown by the 1931 edition". */
  label: string
  /** What it does, in a sentence; heard and shown on pointing. */
  hint: string
  /** Turns the filter off. */
  onRemove: () => void
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        "flex h-7 min-w-0 items-center gap-1.5",
        arrives && LINE_ARRIVES
      )}
    >
      <span className="w-11 shrink-0 type-label text-muted-foreground">
        {lead}
      </span>
      <span
        title={hint}
        className="inline-flex h-control-xs min-w-0 items-center truncate rounded-lg bg-input px-2 type-label text-strong-foreground"
      >
        {label}
      </span>
      <span className="flex-1" />
      <RemoveButton label={`Remove ${label}`} size="md" onClick={onRemove} />
    </div>
  )
}
