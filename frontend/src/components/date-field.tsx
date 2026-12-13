import { useMemo, useState } from "react"

import { Hint } from "@/components/hint"
import { Icon } from "@/components/icons/icon"
import { Calendar } from "@/components/ui/calendar"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  findEmbeddedDate,
  MONTHS,
  words,
  type DateParts,
} from "@/data/evidence"
import { cn } from "@/lib/utils"

/*
 * A date field for First seen, Last seen and Build date: a trigger that
 * reads like the other fields, opening a calendar. Old map dates are often
 * known only to the year or month, so a person picks which to the Day,
 * Month or Year precision before picking the date itself. The redesign's
 * DateField (`21:2458`): the same filled box as an Input, blue edge while
 * open. "1947", "May 1947" and "31 May 1947" are all whole dates.
 */

const PRECISIONS = ["day", "month", "year"] as const
type Precision = (typeof PRECISIONS)[number]

/** Historical gas-line maps go back to the 1800s; nothing here is future. */
const MIN_YEAR = 1850
const THIS_YEAR = new Date().getFullYear()
const YEARS = Array.from(
  { length: THIS_YEAR - MIN_YEAR + 1 },
  (_, i) => MIN_YEAR + i
)

function precisionOf(date: DateParts): Precision {
  if (date.day !== undefined) return "day"
  if (date.month !== undefined) return "month"
  return "year"
}

function toJsDate(date: DateParts): Date {
  return new Date(date.year, (date.month ?? 1) - 1, date.day ?? 1)
}

function fromJsDate(date: Date): DateParts {
  return {
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    day: date.getDate(),
  }
}

export function DateField({
  id,
  value,
  isMixed,
  disabled,
  autoFocus,
  error,
  onChange,
}: {
  id: string
  /** The claim's current text; may not be a date Studio can read at all. */
  value: string
  isMixed: boolean
  disabled?: boolean
  autoFocus?: boolean
  error?: string
  onChange: (next: string) => void
}) {
  const [open, setOpen] = useState(false)
  // Read once: the value as the form opened, so a later clean edit does not
  // erase what the source actually said (shown below as a hint).
  const [original] = useState(value)
  const parsed = useMemo(() => findEmbeddedDate(value), [value])
  const [precision, setPrecision] = useState<Precision>(
    parsed ? precisionOf(parsed.date) : "year"
  )
  const date = parsed?.date

  const commit = (next: DateParts) => {
    onChange(words(next))
    setOpen(false)
  }

  // Once the date is changed, what the source said is under it; while the
  // field still holds it, saying it again is noise.
  const showOriginal = !isMixed && original !== "" && value !== original

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={
            <button
              type="button"
              id={id}
              disabled={disabled}
              autoFocus={autoFocus}
              aria-invalid={!!error}
              className="flex h-control-xs w-full min-w-0 items-center justify-between gap-1.5 rounded-lg border border-transparent bg-input pr-1.5 pl-2 text-left type-label text-strong-foreground transition-colors outline-none focus-visible:border-ring focus-visible:bg-background disabled:cursor-not-allowed disabled:opacity-50 aria-expanded:border-ring aria-expanded:bg-background aria-invalid:border-destructive aria-invalid:bg-background"
            />
          }
        >
          <span className={cn("truncate", isMixed && "text-muted-foreground")}>
            {isMixed ? "Mixed" : value}
          </span>
          <Icon
            name="chevron-down"
            className="size-3 shrink-0 text-muted-foreground"
          />
        </PopoverTrigger>
        <PopoverContent
          align="start"
          aria-label="Pick a date"
          className="w-auto p-2"
        >
          <ToggleGroup
            aria-label="How precisely the date is known"
            value={[precision]}
            onValueChange={(next) => {
              const p = PRECISIONS.find((known) => known === next[0])
              if (p) setPrecision(p)
            }}
            className="mb-2"
          >
            <ToggleGroupItem value="day">Day</ToggleGroupItem>
            <ToggleGroupItem value="month">Month</ToggleGroupItem>
            <ToggleGroupItem value="year">Year</ToggleGroupItem>
          </ToggleGroup>
          {precision === "year" && (
            <YearSelect
              label="Year"
              value={date?.year}
              onChange={(year) => commit({ year })}
            />
          )}
          {precision === "month" && (
            <div className="flex items-center gap-1.5">
              <Select
                items={MONTHS.map((month, i) => ({
                  value: String(i + 1),
                  label: month,
                }))}
                value={date?.month ? String(date.month) : undefined}
                onValueChange={(month) => {
                  if (!month) return
                  commit({
                    year: date?.year ?? THIS_YEAR,
                    month: Number(month),
                  })
                }}
              >
                <SelectTrigger aria-label="Month" className="w-32">
                  <SelectValue placeholder="Month" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {MONTHS.map((month, i) => (
                      <SelectItem key={month} value={String(i + 1)}>
                        {month}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
              <YearSelect
                label="Year"
                value={date?.year}
                onChange={(year) => commit({ year, month: date?.month ?? 1 })}
                className="w-24"
              />
            </div>
          )}
          {precision === "day" && (
            <Calendar
              mode="single"
              captionLayout="dropdown"
              startMonth={new Date(MIN_YEAR, 0)}
              endMonth={new Date(THIS_YEAR, 11)}
              defaultMonth={date ? toJsDate(date) : undefined}
              selected={date ? toJsDate(date) : undefined}
              onSelect={(picked) => {
                if (picked) commit(fromJsDate(picked))
              }}
            />
          )}
        </PopoverContent>
      </Popover>
      {showOriginal && (
        <Hint className="type-meta">Originally: {original}</Hint>
      )}
      {error && <p className="type-micro text-destructive">{error}</p>}
    </div>
  )
}

/** A year dropdown, 1850 to this year: the fast navigation the brief asks for. */
function YearSelect({
  label,
  value,
  onChange,
  className,
}: {
  label: string
  value: number | undefined
  onChange: (year: number) => void
  className?: string
}) {
  return (
    <Select
      items={YEARS.map((year) => ({
        value: String(year),
        label: String(year),
      }))}
      value={value !== undefined ? String(value) : undefined}
      onValueChange={(year) => {
        if (year) onChange(Number(year))
      }}
    >
      <SelectTrigger aria-label={label} className={cn("w-28", className)}>
        <SelectValue placeholder="Year" />
      </SelectTrigger>
      <SelectContent className="max-h-64">
        <SelectGroup>
          {YEARS.map((year) => (
            <SelectItem key={year} value={String(year)}>
              {year}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}
