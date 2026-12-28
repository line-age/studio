import { useId, useState, type KeyboardEvent, type ReactNode } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

import { cn } from "@/lib/utils"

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

/** What a fact's field holds while it is edited, and what Enter and Esc do. */
type FactEditState = ReturnType<typeof useFactEdit>

/**
 * The state of one fact being edited, shared by Details' row and the
 * table's cell so the two never read a value differently: the typed
 * number or text, the unit beside it (the network's usual one to start),
 * why it cannot be saved, and saving. Enter saves, Esc cancels. With
 * `quietWhenUnchanged`, Enter on an empty or unchanged field cancels and
 * says nothing (a cell goes back to what it held).
 */
export function useFactEdit({
  initial,
  kind = { type: "text" },
  errorOf,
  onSave,
  onCancel,
  quietWhenUnchanged = false,
}: {
  initial: string
  kind?: FactEditKind
  errorOf: (text: string) => string | undefined
  onSave: (text: string) => Promise<void>
  onCancel: () => void
  quietWhenUnchanged?: boolean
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
  const unchanged = value === initial.trim() || (empty && initial.trim() === "")
  const quiet = unchanged || (quietWhenUnchanged && empty)
  const shown = failed ?? (quiet ? undefined : error)
  const save = async () => {
    if (quietWhenUnchanged && quiet) return onCancel()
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
  return {
    id,
    kind,
    text,
    unit,
    value,
    saving,
    shown,
    ready: !error && !unchanged && !saving,
    save,
    keys,
    setText: (next: string) => {
      setText(next)
      setFailed(null)
    },
    setUnit: (next: string) => {
      setUnit(next)
      setFailed(null)
    },
  }
}

/**
 * The field a fact edits in (`kind`): a number with its unit chosen beside
 * it, so a bare number is never wrong; a year; a name, offering the names
 * already used; or plain text. `label` is the fact; `name` the spoken name
 * when the field has no visible label. `className` goes on each box.
 */
export function FactFields({
  edit,
  label,
  name,
  className,
  unitClassName,
  startOn,
}: {
  edit: FactEditState
  label: string
  name?: string
  className?: string
  unitClassName?: string
  /** "unit" opens the units at once: the person pressed the unit. */
  startOn?: "unit"
}) {
  const { id, kind, text, unit, saving, shown, keys } = edit
  const field = {
    id,
    // A field that opens on the person's own press takes the cursor.
    autoFocus: startOn !== "unit",
    value: text,
    disabled: saving,
    "aria-label": name,
    "aria-invalid": shown ? true : undefined,
    "aria-describedby": shown ? `${id}-why` : undefined,
    onChange: (event: { target: { value: string } }) =>
      edit.setText(event.target.value),
    onKeyDown: keys,
  }
  if (kind.type === "quantity")
    return (
      <div className="flex min-w-0 flex-1 items-center gap-1.5">
        <Input
          {...field}
          type="number"
          inputMode="decimal"
          step="any"
          className={cn("min-w-0 flex-1", className)}
        />
        {kind.units.length > 1 ? (
          <Select
            items={kind.units.map((u) => ({ value: u, label: u }))}
            value={unit}
            defaultOpen={startOn === "unit"}
            onValueChange={(next) => {
              if (next) edit.setUnit(next)
            }}
          >
            <SelectTrigger
              aria-label={`Unit of ${label}`}
              disabled={saving}
              onKeyDown={keys}
              className={unitClassName}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent
              aria-label={`Units of ${label}`}
              align="end"
              alignItemWithTrigger={false}
              className="min-w-20"
            >
              <SelectGroup>
                {kind.units.map((u) => (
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
    )
  if (kind.type === "year")
    return (
      <Input
        {...field}
        inputMode="numeric"
        maxLength={4}
        placeholder="1947"
        className={cn("w-20", className)}
      />
    )
  if (kind.type === "name")
    return (
      <>
        <Input
          {...field}
          list={`${id}-used`}
          autoComplete="off"
          className={className}
        />
        <datalist id={`${id}-used`}>
          {kind.suggestions.map((used) => (
            <option key={used} value={used} />
          ))}
        </datalist>
      </>
    )
  return <Input {...field} className={className} />
}

/**
 * A fact's value edited where it is, in its row (the click table: "It edits
 * in the row, with no window. Enter saves; Esc cancels"), in the field that
 * fits the fact (`FactFields`), with Save and Cancel under it. Only a value that truly cannot be read says
 * why under the field, and Enter does nothing until it can; a save that
 * fails keeps the field open with the reason.
 */
export function FactEdit({
  label,
  initial,
  kind = { type: "text" },
  errorOf,
  onSave,
  onCancel,
  saveWords = "Save",
  changes,
  startOn,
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
  /** What Save says, by the value typed: "Save on 3 sections". */
  saveWords?: string | ((value: string) => string)
  /** What saving the value typed changes, shown over Save once it can be saved. */
  changes?: (value: string) => ReactNode
  /** "unit" opens the units at once. */
  startOn?: "unit"
}) {
  const edit = useFactEdit({ initial, kind, errorOf, onSave, onCancel })
  return (
    <div className="flex items-start gap-1.5">
      <label
        htmlFor={edit.id}
        className="flex min-h-control-xs w-18 shrink-0 items-center type-label text-foreground"
      >
        {label}
      </label>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <FactFields
          edit={edit}
          label={label}
          className="starting:focus-visible:border-transparent starting:focus-visible:bg-input"
          unitClassName="w-14"
          startOn={startOn}
        />
        {edit.shown && (
          <p
            id={`${edit.id}-why`}
            className="animate-in type-micro text-destructive duration-150 fade-in-0"
          >
            {edit.shown}
          </p>
        )}
        {edit.ready && changes?.(edit.value)}
        <div
          onKeyDown={(event) => {
            if (event.key === "Escape" && !edit.saving) edit.keys(event)
          }}
          className="flex animate-in items-center gap-1.5 pb-1 duration-150 ease-out fade-in-0 slide-in-from-top-1 motion-reduce:slide-in-from-top-0"
        >
          <Button
            size="xs"
            disabled={!edit.ready}
            onClick={() => void edit.save()}
          >
            {edit.saving
              ? "Saving"
              : typeof saveWords === "string"
                ? saveWords
                : saveWords(edit.value)}
          </Button>
          <Button
            size="xs"
            variant="outline"
            disabled={edit.saving}
            onClick={onCancel}
          >
            Cancel
          </Button>
        </div>
      </div>
    </div>
  )
}
