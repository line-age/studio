import { useId, useState, type KeyboardEvent, type ReactNode } from "react"

import { SuggestInput } from "@/components/suggest-input"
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

const YEAR = /^\d{4}$/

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
  errorOf: (text: string, since?: string) => string | undefined
  onSave: (text: string, since?: string) => Promise<void>
  onCancel: () => void
  quietWhenUnchanged?: boolean
}) {
  const quantity = kind.type === "quantity" ? kind : null
  const start = quantity
    ? split(initial, quantity.units, quantity.unit)
    : { number: "", unit: "" }
  // A word is held as store's, however the fact reads.
  const opening =
    kind.type === "word"
      ? (kind.words.find((w) => w.value === initial || w.label === initial)
          ?.value ?? "")
      : initial
  const [text, setText] = useState(quantity ? start.number : opening)
  const [year, setYear] = useState("")
  const [unit, setUnit] = useState(start.unit)
  const [failed, setFailed] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const id = useId()
  // What the field says, as the rules read it: "16 in", "1947", a name.
  const value = quantity && unit ? `${text.trim()} ${unit}` : text.trim()
  const empty = text.trim() === ""
  const since = year.trim() || undefined
  const dated = kind.type === "year" ? text.trim() : since
  const error = empty
    ? "Give a value."
    : dated !== undefined && !YEAR.test(dated)
      ? "Give a year, like 1947."
      : errorOf(value, since)
  const unchanged =
    since === undefined &&
    (value === opening.trim() || (empty && opening.trim() === ""))
  const quiet = unchanged || (quietWhenUnchanged && empty)
  const shown = failed ?? (quiet ? undefined : error)
  const save = async () => {
    if (quietWhenUnchanged && quiet) return onCancel()
    if (error || saving || unchanged) return
    setSaving(true)
    try {
      await (since ? onSave(value, since) : onSave(value))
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
    year,
    value,
    since,
    saving,
    shown,
    ready: !error && !unchanged && !saving,
    save,
    keys,
    setText: (next: string) => {
      setText(next)
      setFailed(null)
    },
    setYear: (next: string) => {
      setYear(next)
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
 * already used; a word picked from its list; or plain text. `label` is the fact; `name` the spoken name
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
    onKeyDown: keys,
  }
  const typed = (event: { target: { value: string } }) =>
    edit.setText(event.target.value)
  if (kind.type === "quantity")
    return (
      <div className="flex min-w-0 flex-1 items-center gap-1.5">
        <Input
          {...field}
          onChange={typed}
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
        onChange={typed}
        inputMode="numeric"
        maxLength={4}
        placeholder="1947"
        className={cn("w-20", className)}
      />
    )
  if (kind.type === "word")
    return (
      <Select
        items={kind.words}
        value={text || null}
        onValueChange={(next) => {
          if (next) edit.setText(next)
        }}
      >
        <SelectTrigger
          id={id}
          autoFocus
          aria-label={name ?? label}
          aria-invalid={field["aria-invalid"]}
          aria-describedby={field["aria-describedby"]}
          disabled={saving}
          className={cn("w-full", className)}
        >
          <SelectValue placeholder="Choose" />
        </SelectTrigger>
        <SelectContent
          aria-label={`Words of ${label}`}
          align="start"
          alignItemWithTrigger={false}
        >
          <SelectGroup>
            {kind.words.map((word) => (
              <SelectItem key={word.value} value={word.value}>
                {word.label}
                {word.note && (
                  <span className="ml-auto type-micro text-muted-foreground">
                    {word.note}
                  </span>
                )}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    )
  if (kind.type === "name")
    return (
      <SuggestInput
        {...field}
        label={label}
        suggestions={kind.suggestions}
        onValueChange={edit.setText}
        className={className}
      />
    )
  return <Input {...field} onChange={typed} className={className} />
}

const LABEL = "flex min-h-control-xs items-center type-label text-foreground"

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
  errorOf: (text: string, since?: string) => string | undefined
  /** Saves the text, and the year a picked word holds from; throws with the reason when it was not saved. */
  onSave: (text: string, since?: string) => Promise<void>
  onCancel: () => void
  /** What Save says, by the value typed: "Save on 3 sections". */
  saveWords?: string | ((value: string, since?: string) => string)
  /** What saving the value typed changes, shown over Save once it can be saved. */
  changes?: (value: string, since?: string) => ReactNode
  /** "unit" opens the units at once. */
  startOn?: "unit"
}) {
  const edit = useFactEdit({ initial, kind, errorOf, onSave, onCancel })
  return (
    <div className="grid grid-cols-[calc(var(--spacing)*18)_minmax(0,1fr)] items-start gap-1.5">
      <label htmlFor={edit.id} className={LABEL}>
        {label}
      </label>
      <FactFields
        edit={edit}
        label={label}
        className="starting:focus-visible:border-transparent starting:focus-visible:bg-input"
        unitClassName="w-14"
        startOn={startOn}
      />
      {kind.type === "word" && (
        <>
          <label htmlFor={`${edit.id}-since`} className={LABEL}>
            Since
          </label>
          <Input
            id={`${edit.id}-since`}
            value={edit.year}
            onChange={(event) => edit.setYear(event.target.value)}
            onKeyDown={edit.keys}
            disabled={edit.saving}
            inputMode="numeric"
            maxLength={4}
            placeholder="Year"
          />
        </>
      )}
      <div className="col-start-2 flex min-w-0 flex-col gap-1.5">
        {edit.shown && (
          <p
            id={`${edit.id}-why`}
            className="animate-in type-micro text-destructive duration-150 fade-in-0"
          >
            {edit.shown}
          </p>
        )}
        {edit.ready && changes?.(edit.value, edit.since)}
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
                : saveWords(edit.value, edit.since)}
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
