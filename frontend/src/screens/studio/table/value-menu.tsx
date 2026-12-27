import { useId, useState, type ReactElement } from "react"

import { StatusWord } from "@/components/status-word"
import { EmptyState } from "@/components/empty-state"
import { SearchBox } from "@/components/search-box"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { formatCount } from "@/data/derive"
import { onPickKeys } from "@/lib/pick-keys"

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
        onKeyDown={onPickKeys}
        align="start"
        className="w-64 gap-1 p-1.5"
      >
        <SearchBox
          aria-label={`Search ${noun}`}
          placeholder={`Search ${formatCount(options.length)} ${noun}`}
          value={find}
          onChange={(event) => setFind(event.target.value)}
        />
        <ul aria-label={noun} className="flex max-h-64 flex-col overflow-auto">
          {found.map((o, i) => (
            <li
              key={o.value}
              className="flex h-6.5 items-center gap-1.75 rounded-md px-1.75 hover:bg-hover has-focus-visible:bg-hover"
            >
              <Checkbox
                data-pick=""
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
          {found.length === 0 && find.trim() !== "" && (
            <li>
              <EmptyState
                kind="no-matches"
                query={find}
                className="px-1.75 py-1 type-label"
              />
            </li>
          )}
          {unknown > 0 && find.trim() === "" && (
            <li className="flex h-6.5 items-center gap-1.75 rounded-md px-1.75 hover:bg-hover has-focus-visible:bg-hover">
              <Checkbox
                data-pick=""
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
