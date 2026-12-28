import { useState, type KeyboardEvent, type ReactNode } from "react"

import { Chip } from "@/components/chip"
import { Icon } from "@/components/icons/icon"
import { RemoveButton } from "@/components/remove-button"
import { StatusWord } from "@/components/status-word"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"

import { LINK } from "./card-frame"

/** A fact the card can look for: its key, its name, and whether it is known. */
export type SearchFact = { key: string; label: string; held: boolean }

/** A note under a row, with one way back to what the Agent offered. */
export type RowNote = { text: string; back?: string; onBack?: () => void }

/** The most towns one search takes, as the Agent's contract has it. */
const MOST_TOWNS = 20
const YEAR = /^(1[89]|20)\d{2}$/

function Row({
  label,
  note,
  children,
}: {
  label: string
  note?: RowNote | null
  children: ReactNode
}) {
  return (
    <div role="group" aria-label={label} className="flex gap-2">
      <span className="w-16 shrink-0 py-0.75 type-label text-muted-foreground">
        {label}
      </span>
      <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
        <div className="flex max-w-full flex-wrap items-center gap-1">
          {children}
        </div>
        {note?.text ? (
          <p className="type-micro text-muted-foreground">{note.text}</p>
        ) : null}
        {note?.back ? (
          <button type="button" onClick={note.onBack} className={LINK}>
            {note.back}
          </button>
        ) : null}
      </div>
    </div>
  )
}

function AddButton({
  label,
  ...props
}: { label: string } & React.ComponentProps<typeof Button>) {
  return (
    <Button variant="ghost" size="icon-xs" aria-label={label} {...props}>
      <Icon name="plus" />
    </Button>
  )
}

function AddFact({
  facts,
  onAdd,
}: {
  facts: readonly SearchFact[]
  onAdd: (key: string) => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<AddButton label="Add a fact" />} />
      <DropdownMenuContent className="min-w-48">
        {facts.map((fact) => (
          <DropdownMenuItem key={fact.key} onClick={() => onAdd(fact.key)}>
            <span className="flex-1">{fact.label}</span>
            {fact.held ? (
              <span className="type-micro text-muted-foreground">Held</span>
            ) : (
              <StatusWord kind="unknown" className="type-micro" />
            )}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function AddTown({ onAdd }: { onAdd: (towns: string[]) => void }) {
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState("")
  const close = () => {
    setTyped("")
    setOpen(false)
  }
  if (!open)
    return <AddButton label="Add a town" onClick={() => setOpen(true)} />
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault()
      event.stopPropagation()
      close()
    }
    if (event.key === "Enter") {
      event.preventDefault()
      const towns = typed
        .split(",")
        .map((town) => town.trim())
        .filter(Boolean)
      if (towns.length > 0) onAdd(towns)
      close()
    }
  }
  return (
    <Input
      autoFocus
      aria-label="Town to add"
      placeholder="Town, then Enter"
      maxLength={80}
      className="w-36"
      value={typed}
      onChange={(event) => setTyped(event.target.value)}
      onKeyDown={onKeyDown}
    />
  )
}

function YearsEditor({
  years,
  onSave,
  onCancel,
}: {
  years: readonly number[]
  onSave: (years: [number, number]) => void
  onCancel: () => void
}) {
  const [from, setFrom] = useState(String(years[0] ?? ""))
  const [to, setTo] = useState(String(years.at(-1) ?? ""))
  const [wrong, setWrong] = useState(false)
  const save = () => {
    const last = to.trim() || from.trim()
    if (!YEAR.test(from.trim()) || !YEAR.test(last) || +from > +last)
      return setWrong(true)
    onSave([+from, +last])
  }
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Enter") {
      event.preventDefault()
      save()
    }
    if (event.key === "Escape") {
      event.preventDefault()
      event.stopPropagation()
      onCancel()
    }
  }
  const field = {
    inputMode: "numeric" as const,
    maxLength: 4,
    className: "w-14",
    "aria-invalid": wrong,
    onKeyDown,
  }
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-1.5 type-label text-muted-foreground">
        <Input
          {...field}
          autoFocus
          aria-label="From year"
          value={from}
          onChange={(event) => setFrom(event.target.value)}
        />
        to
        <Input
          {...field}
          aria-label="To year"
          value={to}
          onChange={(event) => setTo(event.target.value)}
        />
      </div>
      {wrong ? (
        <p role="alert" className="type-micro text-destructive">
          Give two years, the earlier one first.
        </p>
      ) : null}
      <div className="flex gap-1.5">
        <Button size="sm" onClick={save}>
          Save
        </Button>
        <Button size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  )
}

/**
 * What a waiting search looks for, as chips the person can change on the card
 * before Search (Figma `592:939`): facts, years and towns. A cross takes one
 * off, the plus adds one, a press on the years edits them in their row. Nothing
 * here spends anything: only Search does.
 */
export function SearchTerms({
  facts,
  moreFacts,
  factsNote,
  onFacts,
  years,
  yearsWords,
  yearsNote,
  onYears,
  towns,
  townsNote,
  onTowns,
}: {
  /** What is looked for, in the order it was asked. */
  facts: readonly SearchFact[]
  /** What else a source can be searched for here, Unknown ones first. */
  moreFacts: readonly SearchFact[]
  factsNote?: RowNote | null
  onFacts: (keys: string[]) => void
  /** [from, to]; empty once taken off. */
  years: readonly number[]
  yearsWords: string
  yearsNote?: RowNote | null
  onYears: (years: number[]) => void
  towns: readonly string[]
  townsNote?: RowNote | null
  onTowns: (towns: string[]) => void
}) {
  const [editingYears, setEditingYears] = useState(false)
  const keys = facts.map((fact) => fact.key)
  return (
    <div className="flex flex-col gap-2">
      <Row label="Facts" note={factsNote}>
        {facts.map((fact) => (
          <Chip
            key={fact.key}
            removeLabel={`Remove ${fact.label}`}
            onRemove={() => onFacts(keys.filter((key) => key !== fact.key))}
          >
            {fact.label}
          </Chip>
        ))}
        {moreFacts.length > 0 ? (
          <AddFact facts={moreFacts} onAdd={(key) => onFacts([...keys, key])} />
        ) : null}
      </Row>
      <Row label="Years" note={editingYears ? null : yearsNote}>
        {editingYears ? (
          <YearsEditor
            years={years}
            onSave={(next) => {
              onYears(next)
              setEditingYears(false)
            }}
            onCancel={() => setEditingYears(false)}
          />
        ) : years.length > 0 ? (
          <span className="inline-flex items-center gap-1 rounded-lg bg-input py-0.75 pr-1.5 pl-1.75 type-label text-foreground">
            <button
              type="button"
              aria-label={`Change the years, ${yearsWords}`}
              className="rounded-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
              onClick={() => setEditingYears(true)}
            >
              {yearsWords}
            </button>
            <RemoveButton
              label="Remove the years"
              onClick={() => onYears([])}
            />
          </span>
        ) : (
          <AddButton label="Add years" onClick={() => setEditingYears(true)} />
        )}
      </Row>
      <Row label="Towns" note={townsNote}>
        {towns.map((town) => (
          <Chip
            key={town}
            removeLabel={`Remove ${town}`}
            onRemove={() => onTowns(towns.filter((t) => t !== town))}
          >
            {town}
          </Chip>
        ))}
        {towns.length < MOST_TOWNS ? (
          <AddTown
            onAdd={(added) =>
              onTowns([...new Set([...towns, ...added])].slice(0, MOST_TOWNS))
            }
          />
        ) : null}
      </Row>
    </div>
  )
}
