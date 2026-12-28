import type { FocusEvent } from "react"

import { FactFields, useFactEdit } from "../details/fact-edit"
import type { FactEditKind } from "../details/fact-edit-kind"

/**
 * A cell being edited where it is, in the same field
 * Details edits the fact in (`FactFields`), so the two never disagree: a
 * number with its unit beside it, a year, a name with the names already
 * used, or text. Enter saves; Esc, or leaving the cell, puts it back. A
 * value the rules refuse says why under the cell and Enter waits.
 */
export function CellEdit({
  label,
  fact,
  initial,
  kind,
  check,
  onSave,
  onCancel,
}: {
  /** The field's spoken name: "Owner of Alder to Birch". */
  label: string
  /** The fact, for the unit's spoken name: "Unit of Voltage". */
  fact: string
  /** What the cell held; empty for Unknown. */
  initial: string
  /** Which field the fact edits in. */
  kind?: FactEditKind
  /** Why a typed value cannot be saved, or undefined when it can. */
  check: (text: string) => string | undefined
  /** Saves the typed value; the cell goes back once it resolves. */
  onSave: (text: string) => Promise<void>
  onCancel: () => void
}) {
  const edit = useFactEdit({
    initial,
    kind,
    errorOf: check,
    onSave,
    onCancel,
    quietWhenUnchanged: true,
  })
  // Leaving the cell puts it back; moving to its unit (or the unit's list,
  // which opens outside the cell) does not.
  const left = (event: FocusEvent<HTMLDivElement>) => {
    const to = event.relatedTarget
    if (edit.saving || !to) return to ? undefined : onCancel()
    if (event.currentTarget.contains(to)) return
    if (to.closest("[data-slot=select-content], [data-slot=suggest-content]"))
      return
    onCancel()
  }
  return (
    <div
      onBlur={left}
      className="relative flex h-[calc(var(--spacing-table-row)-1px)] items-center gap-1 bg-background pr-1"
    >
      <FactFields
        edit={edit}
        label={fact}
        name={label}
        className="h-full [appearance:textfield] rounded-none border-0 bg-background px-2 shadow-none focus-visible:ring-0 aria-invalid:text-destructive aria-invalid:ring-0 [&::-webkit-inner-spin-button]:appearance-none"
      />
      {/* Over the unit, which cannot be changed while it saves. */}
      {edit.saving && (
        <span className="absolute inset-y-0 right-0 flex min-w-14 items-center justify-end bg-background pr-2 type-micro text-muted-foreground">
          Saving
        </span>
      )}
      {edit.shown && (
        <span
          id={`${edit.id}-why`}
          role="alert"
          className="absolute top-full left-0 z-20 mt-0.5 w-max max-w-64 rounded-md bg-popover px-2 py-1 type-micro text-destructive shadow-float"
        >
          {edit.shown}
        </span>
      )}
    </div>
  )
}
