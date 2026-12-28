import { useId, useState, type FormEvent } from "react"

import { Icon } from "@/components/icons/icon"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

const UNKNOWN = "Unknown"

/** One fact the dialog asks for: typed, or chosen when it has words. */
export interface NewPipelineField {
  /** The fact: "Name", "Owner". */
  label: string
  /** The words it is chosen from, each with how it reads. */
  words?: readonly { value: string; label: string }[]
  /** Values already used, offered while typing. */
  used?: readonly string[]
}

function FieldRow({
  field,
  value,
  error,
  disabled,
  onChange,
}: {
  field: NewPipelineField
  value: string
  error: string | undefined
  disabled: boolean
  onChange: (value: string) => void
}) {
  const id = useId()
  const { label, words, used } = field
  return (
    <div className="flex items-start gap-2">
      <label
        htmlFor={id}
        className="flex min-h-control-xs w-18 shrink-0 items-center type-label text-foreground"
      >
        {label}
      </label>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {words ? (
          <Select
            items={[{ value: null, label: UNKNOWN }, ...words]}
            value={value === "" ? null : value}
            onValueChange={(next) => onChange(next ?? "")}
          >
            <SelectTrigger id={id} disabled={disabled} className="w-full">
              <SelectValue placeholder={UNKNOWN} />
            </SelectTrigger>
            <SelectContent aria-label={label} alignItemWithTrigger={false}>
              <SelectGroup>
                <SelectItem value={null}>{UNKNOWN}</SelectItem>
                {words.map((word) => (
                  <SelectItem key={word.value} value={word.value}>
                    {word.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        ) : (
          <Input
            id={id}
            value={value}
            disabled={disabled}
            placeholder={UNKNOWN}
            autoComplete="off"
            list={used ? `${id}-used` : undefined}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-why` : undefined}
            onChange={(event) => onChange(event.target.value)}
          />
        )}
        {used && (
          <datalist id={`${id}-used`}>
            {used.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
        )}
        {error && (
          <p id={`${id}-why`} className="type-micro text-destructive">
            {error}
          </p>
        )}
      </div>
    </div>
  )
}

/**
 * Asks what a new pipeline is before it is made of the selected sections
 * (Figma `708:9204`): its name and the other facts a pipeline can hold, each
 * of which may stay Unknown. The one change made in a modal (the owner,
 * 2026-12-28). A save that fails keeps it open with the reason.
 */
export function NewPipelineDialog({
  open,
  line,
  from,
  moves,
  fields,
  initial,
  errorOf,
  onCreate,
  onClose,
}: {
  open: boolean
  /** The network's word for it: "pipeline", "line". */
  line: string
  /** What it is made of: "12 sections · 124 mi". */
  from: string
  /** Which sections leave another pipeline, or null when none does. */
  moves: string | null
  fields: readonly NewPipelineField[]
  /** What the fields open with, by fact: a name typed in the picker. */
  initial?: Readonly<Record<string, string>>
  /** Why typed text cannot be the fact's value, or undefined when it can. */
  errorOf: (label: string, text: string) => string | undefined
  /** Makes it with the facts filled in; throws with the reason when it was not made. */
  onCreate: (
    facts: readonly { attribute: string; value: string }[]
  ) => Promise<void>
  onClose: () => void
}) {
  const [values, setValues] = useState<Readonly<Record<string, string>>>(
    initial ?? {}
  )
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState<string | null>(null)
  const said = (label: string) => values[label] ?? ""
  const wrong = fields.some((f) => errorOf(f.label, said(f.label)))
  const create = async (event: FormEvent) => {
    event.preventDefault()
    if (saving || wrong) return
    setSaving(true)
    setFailed(null)
    try {
      await onCreate(
        fields.flatMap(({ label }) => {
          const value = said(label).trim()
          return value ? [{ attribute: label, value }] : []
        })
      )
    } catch (thrown) {
      setFailed(thrown instanceof Error ? thrown.message : String(thrown))
      setSaving(false)
    }
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !saving) onClose()
      }}
    >
      <DialogContent showCloseButton={false}>
        <form onSubmit={(event) => void create(event)} className="grid gap-4">
          <DialogHeader className="gap-1">
            <DialogTitle>New {line}</DialogTitle>
            <DialogDescription>From {from}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            {fields.map((field) => (
              <FieldRow
                key={field.label}
                field={field}
                value={said(field.label)}
                error={errorOf(field.label, said(field.label))}
                disabled={saving}
                onChange={(value) =>
                  setValues((held) => ({ ...held, [field.label]: value }))
                }
              />
            ))}
          </div>
          {moves && (
            <p className="flex items-start gap-1.5 type-label text-foreground">
              <Icon name="warning" className="size-3.5 shrink-0" />
              {moves}
            </p>
          )}
          {failed && (
            <p role="alert" className="type-label text-destructive">
              {failed}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              disabled={saving}
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving || wrong}>
              {saving ? "Creating" : `Create ${line}`}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
