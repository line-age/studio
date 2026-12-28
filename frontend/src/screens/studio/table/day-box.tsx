import { useState } from "react"

import { Icon } from "@/components/icons/icon"
import { Calendar } from "@/components/ui/calendar"
import { fieldBox } from "@/components/ui/field-box"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { formatDateRange } from "@/lib/date-range"
import { cn } from "@/lib/utils"

const toDate = (day: string) => {
  const [year, month, date] = day.split("-").map(Number)
  return new Date(year, month - 1, date)
}

const toDay = (date: Date) =>
  [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-")

/**
 * One end of a filter row's range of days: the day chosen, or what to do,
 * and a calendar under it.
 */
export function DayBox({
  label,
  value,
  invalid = false,
  onChange,
}: {
  /** Its spoken name: "Created from". */
  label: string
  /** The day, as "2026-11-13"; null while none is chosen. */
  value: string | null
  /** The range cannot be true: the box is red. */
  invalid?: boolean
  /** Called with the day picked; the calendar closes. */
  onChange: (day: string) => void
}) {
  const [open, setOpen] = useState(false)
  const date = value === null ? undefined : toDate(value)
  const said = value === null ? null : formatDateRange(value, value)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <button
            type="button"
            aria-label={`${label}: ${said ?? "choose a day"}`}
            aria-invalid={invalid || undefined}
            className={cn(
              fieldBox,
              "inline-flex h-control-xs shrink-0 items-center gap-1.5 px-2",
              said === null && "text-muted-foreground"
            )}
          />
        }
      >
        <Icon name="calendar" className="size-4 text-muted-foreground" />
        {said ?? "Choose a day"}
      </PopoverTrigger>
      <PopoverContent align="start" aria-label={label} className="w-auto p-2">
        <Calendar
          mode="single"
          defaultMonth={date}
          selected={date}
          onSelect={(picked) => {
            if (!picked) return
            onChange(toDay(picked))
            setOpen(false)
          }}
        />
      </PopoverContent>
    </Popover>
  )
}
