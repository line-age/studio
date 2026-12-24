import { useId, useState, type ReactElement } from "react"

import { StatusWord } from "@/components/status-word"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { formatCount } from "@/data/derive"

import type { ValueOption } from "./filter-facts"

/**
 * The values a row picks among (Figma ValueMenu, `13:1171`): a search,
 * then each value with how many sections hold it, ticked when chosen;
 * Unknown last, in its orange word. Ticking Unknown asks for sections that
 * hold none.
 */
export function ValueMenu({
  trigger,
  noun,
  options,
  unknown,
  none,
  chosen,
  unknownChosen,
  onChange,
  onUnknown,
}: {
  /** What opens it: the row's values. */
  trigger: ReactElement
  /** What the values are, for the search's words: "owners". */
  noun: string
  options: readonly ValueOption[]
  /** How many sections hold none. */
  unknown: number
  /** What holding none says, where that is not Unknown. */
  none?: string
  chosen: readonly string[]
  /** Whether the row asks for Unknown. */
  unknownChosen: boolean
  onChange: (values: string[]) => void
  onUnknown: () => void
}) {
  const [find, setFind] = useState("")
  const id = useId()
  const found = options.filter((o) =>
    o.label.toLocaleLowerCase().includes(find.trim().toLocaleLowerCase())
  )
  const toggle = (value: string, on: boolean) =>
    onChange(on ? [...chosen, value] : chosen.filter((v) => v !== value))
  return (
    <Popover onOpenChange={(open) => !open && setFind("")}>
      <PopoverTrigger render={trigger} />
      <PopoverContent
        aria-label={`Choose ${noun}`}
        align="start"
        className="w-64 gap-1 rounded-xl p-1.5 shadow-float"
      >
        <input
          type="search"
          aria-label={`Search ${noun}`}
          placeholder={`Search ${formatCount(options.length)} ${noun}`}
          value={find}
          onChange={(event) => setFind(event.target.value)}
          className="h-control-xs rounded-lg bg-input px-2 type-label text-strong-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
        />
        <ul aria-label={noun} className="flex max-h-64 flex-col overflow-auto">
          {found.map((o, i) => (
            <li
              key={o.value}
              className="flex h-6.5 items-center gap-2 rounded-md px-1.5 hover:bg-hover"
            >
              <Checkbox
                id={`${id}-${i}`}
                checked={chosen.includes(o.value)}
                onCheckedChange={(on) => toggle(o.value, on)}
              />
              <label
                htmlFor={`${id}-${i}`}
                className="min-w-0 flex-1 truncate type-label text-strong-foreground"
              >
                {o.label}
              </label>
              <span className="type-micro text-muted-foreground">
                {formatCount(o.count)}
              </span>
            </li>
          ))}
          {unknown > 0 && find.trim() === "" && (
            <li className="flex h-6.5 items-center gap-2 rounded-md px-1.5 hover:bg-hover">
              <Checkbox
                id={`${id}-unknown`}
                checked={unknownChosen}
                onCheckedChange={onUnknown}
              />
              <label
                htmlFor={`${id}-unknown`}
                className="min-w-0 flex-1 type-label"
              >
                {none ?? <StatusWord kind="unknown" />}
              </label>
              <span className="type-micro text-muted-foreground">
                {formatCount(unknown)}
              </span>
            </li>
          )}
        </ul>
      </PopoverContent>
    </Popover>
  )
}
