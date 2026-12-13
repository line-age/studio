import { useId, useState } from "react"

import { Input } from "@/components/ui/input"

/**
 * A fact's value edited where it is, in its row (the click table: "It edits
 * in the row, with no window. Enter saves; Esc cancels"). A value the rules
 * refuse says why under the field, and Enter does nothing until it is
 * valid; a save that fails keeps the field open with the reason.
 */
export function FactEdit({
  label,
  initial,
  errorOf,
  onSave,
  onCancel,
}: {
  /** The fact, as the field's name. */
  label: string
  /** What the field opens with: the value that holds now, or empty. */
  initial: string
  /** Why typed text cannot be the value, or undefined when it can. */
  errorOf: (text: string) => string | undefined
  /** Saves the text; throws with the reason when it was not saved. */
  onSave: (text: string) => Promise<void>
  onCancel: () => void
}) {
  const [text, setText] = useState(initial)
  const [failed, setFailed] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const id = useId()
  const empty = text.trim() === ""
  const error = empty ? "Give a value." : errorOf(text)
  const shown = failed ?? (text !== initial ? error : undefined)
  const save = async () => {
    if (error || saving || text.trim() === initial.trim()) return
    setSaving(true)
    try {
      await onSave(text.trim())
    } catch (thrown) {
      setFailed(thrown instanceof Error ? thrown.message : String(thrown))
      setSaving(false)
    }
  }
  return (
    <div className="flex items-start gap-1.5">
      <label
        htmlFor={id}
        className="w-16 shrink-0 py-1 type-label text-foreground"
      >
        {label}
      </label>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <Input
          id={id}
          // A field that opens on the person's own press takes the cursor.
          autoFocus
          value={text}
          disabled={saving}
          aria-invalid={shown ? true : undefined}
          aria-describedby={shown ? `${id}-why` : undefined}
          onChange={(event) => {
            setText(event.target.value)
            setFailed(null)
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault()
              void save()
            } else if (event.key === "Escape") {
              event.preventDefault()
              event.stopPropagation()
              onCancel()
            }
          }}
        />
        {shown && (
          <p id={`${id}-why`} className="type-micro text-destructive">
            {shown}
          </p>
        )}
        {saving && <p className="type-micro text-muted-foreground">Saving</p>}
      </div>
    </div>
  )
}
