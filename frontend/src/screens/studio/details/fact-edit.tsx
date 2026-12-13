import { useId, useState, type KeyboardEvent } from "react"

import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

import type { FactEditKind } from "./fact-edit-kind"

/** "16 in" read back as its number and unit; a value in no known unit stays whole. */
function split(initial: string, units: readonly string[], unit: string) {
  const match = /^\s*(-?\d+(?:\.\d+)?)\s*(\S*)\s*$/.exec(initial)
  if (!match) return { number: "", unit }
  const said = match[2]
  return {
    number: match[1],
    unit: said && units.includes(said) ? said : unit,
  }
}

/**
 * A fact's value edited where it is, in its row (the click table: "It edits
 * in the row, with no window. Enter saves; Esc cancels"). The field fits
 * the fact (`kind`): a number with its unit chosen beside it, so a bare
 * number is never wrong; a year; a name, offering the names already used;
 * or plain text. Only a value that truly cannot be read says why under the
 * field, and Enter does nothing until it can; a save that fails keeps the
 * field open with the reason.
 */
export function FactEdit({
  label,
  initial,
  kind = { type: "text" },
  errorOf,
  onSave,
  onCancel,
}: {
  /** The fact, as the field's name. */
  label: string
  /** What the field opens with: the value that holds now, or empty. */
  initial: string
  /** Which field the fact edits in. */
  kind?: FactEditKind
  /** Why typed text cannot be the value, or undefined when it can. */
  errorOf: (text: string) => string | undefined
  /** Saves the text; throws with the reason when it was not saved. */
  onSave: (text: string) => Promise<void>
  onCancel: () => void
}) {
  const quantity = kind.type === "quantity" ? kind : null
  const start = quantity
    ? split(initial, quantity.units, quantity.unit)
    : { number: "", unit: "" }
  const [text, setText] = useState(quantity ? start.number : initial)
  const [unit, setUnit] = useState(start.unit)
  const [failed, setFailed] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const id = useId()
  // What the field says, as the rules read it: "16 in", "1947", a name.
  const value = quantity && unit ? `${text.trim()} ${unit}` : text.trim()
  const empty = text.trim() === ""
  const error = empty
    ? "Give a value."
    : kind.type === "year" && !/^\d{4}$/.test(text.trim())
      ? "Give a year, like 1947."
      : errorOf(value)
  const unchanged = value === initial.trim()
  const shown = failed ?? (unchanged ? undefined : error)
  const save = async () => {
    if (error || saving || unchanged) return
    setSaving(true)
    try {
      await onSave(value)
    } catch (thrown) {
      setFailed(thrown instanceof Error ? thrown.message : String(thrown))
      setSaving(false)
    }
  }
  const keys = (event: KeyboardEvent) => {
    if (event.key === "Enter") {
      event.preventDefault()
      void save()
    } else if (event.key === "Escape") {
      event.preventDefault()
      event.stopPropagation()
      onCancel()
    }
  }
  const field = {
    id,
    // A field that opens on the person's own press takes the cursor.
    autoFocus: true,
    value: text,
    disabled: saving,
    "aria-invalid": shown ? true : undefined,
    "aria-describedby": shown ? `${id}-why` : undefined,
    onChange: (event: { target: { value: string } }) => {
      setText(event.target.value)
      setFailed(null)
    },
    onKeyDown: keys,
  }
  return (
    <div className="flex items-start gap-1.5">
      <label
        htmlFor={id}
        className="flex min-h-6 w-16 shrink-0 items-center type-label text-foreground"
      >
        {label}
      </label>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        {quantity ? (
          <div className="flex items-center gap-1">
            <Input
              {...field}
              type="number"
              inputMode="decimal"
              step="any"
              className="min-w-0 flex-1"
            />
            {quantity.units.length > 1 ? (
              <Select
                items={quantity.units.map((u) => ({ value: u, label: u }))}
                value={unit}
                onValueChange={(next) => {
                  if (next) setUnit(next)
                  setFailed(null)
                }}
              >
                <SelectTrigger
                  aria-label={`Unit of ${label}`}
                  disabled={saving}
                  onKeyDown={keys}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {quantity.units.map((u) => (
                      <SelectItem key={u} value={u}>
                        {u}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            ) : (
              unit && (
                <span className="type-label text-muted-foreground">{unit}</span>
              )
            )}
          </div>
        ) : kind.type === "year" ? (
          <Input
            {...field}
            inputMode="numeric"
            maxLength={4}
            placeholder="1947"
            className="w-20"
          />
        ) : kind.type === "name" ? (
          <>
            <Input {...field} list={`${id}-used`} autoComplete="off" />
            <datalist id={`${id}-used`}>
              {kind.suggestions.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          </>
        ) : (
          <Input {...field} />
        )}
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
