import { useId, useState } from "react"

import { cn } from "@/lib/utils"

/**
 * A cell being edited where it is (Figma Cell, Editing): the value in a
 * box, the cursor in it. Enter saves, Esc or leaving the cell puts it back.
 * A value the rules refuse says why under the cell and Enter waits.
 */
export function CellEdit({
  label,
  initial,
  check,
  onSave,
  onCancel,
}: {
  /** The box's spoken name: "Owner of Alder to Birch". */
  label: string
  /** What the cell held; empty for Unknown. */
  initial: string
  /** Why a typed value cannot be saved, or undefined when it can. */
  check: (text: string) => string | undefined
  /** Saves the typed value; the cell goes back once it resolves. */
  onSave: (text: string) => Promise<void>
  onCancel: () => void
}) {
  const [text, setText] = useState(initial)
  const [saving, setSaving] = useState(false)
  const error = check(text)
  const errorId = useId()
  const save = async () => {
    // Nothing typed, or nothing changed: nothing to write.
    if (text.trim() === "" || text.trim() === initial.trim()) return onCancel()
    if (error) return
    setSaving(true)
    try {
      await onSave(text.trim())
    } finally {
      setSaving(false)
    }
  }
  return (
    <div className="relative flex h-[calc(var(--spacing-table-row)-1px)] items-center">
      <input
        // Opened by a click on the cell: the cursor goes in at once.
        autoFocus
        aria-label={label}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        value={text}
        disabled={saving}
        onChange={(event) => setText(event.target.value)}
        onBlur={() => !saving && onCancel()}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault()
            void save()
          } else if (event.key === "Escape") {
            event.preventDefault()
            onCancel()
          }
        }}
        className={cn(
          "h-full w-full bg-background px-2 type-body text-strong-foreground outline-none",
          error && "text-destructive"
        )}
      />
      {saving && (
        <span className="absolute right-2 type-micro text-muted-foreground">
          Saving
        </span>
      )}
      {error && (
        <span
          id={errorId}
          role="alert"
          className="absolute top-full left-0 z-20 mt-0.5 w-max max-w-64 rounded-md bg-popover px-2 py-1 type-micro text-destructive shadow-float"
        >
          Not valid. {error}
        </span>
      )}
    </div>
  )
}
