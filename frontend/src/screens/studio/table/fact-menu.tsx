import { useState, type ReactElement } from "react"

import { TypeBadge } from "@/components/type-badge"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"

import type { FilterFact } from "./filter-facts"

/**
 * The facts a row can ask about (Figma FactMenu, `13:1199`): a search,
 * then each fact with its type. Only facts that tell the sections apart
 * are given to it.
 */
export function FactMenu({
  trigger,
  facts,
  onPick,
}: {
  /** What opens it: the row's fact, or Add filter. */
  trigger: ReactElement
  /** The facts offered, in order. */
  facts: readonly FilterFact[]
  /** Called with the fact chosen; the menu closes. */
  onPick: (fact: FilterFact) => void
}) {
  const [open, setOpen] = useState(false)
  const [find, setFind] = useState("")
  const found = facts.filter((f) =>
    f.label.toLocaleLowerCase().includes(find.trim().toLocaleLowerCase())
  )
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) setFind("")
      }}
    >
      <PopoverTrigger render={trigger} />
      <PopoverContent
        aria-label="Choose a fact"
        align="start"
        className="w-55 gap-1 rounded-xl p-1.5 shadow-float"
      >
        <input
          type="search"
          aria-label="Search facts"
          placeholder="Search facts"
          value={find}
          onChange={(event) => setFind(event.target.value)}
          className="h-control-xs rounded-lg bg-input px-2 type-label text-strong-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
        />
        <ul aria-label="Facts" className="flex flex-col">
          {found.map((fact) => (
            <li key={fact.key}>
              <button
                type="button"
                onClick={() => {
                  onPick(fact)
                  setOpen(false)
                  setFind("")
                }}
                className="flex h-6.5 w-full items-center gap-2 rounded-md px-1.5 type-label text-strong-foreground outline-none hover:bg-hover focus-visible:bg-hover"
              >
                <TypeBadge
                  type={
                    fact.type === "number" || fact.type === "year"
                      ? "number"
                      : "text"
                  }
                />
                {fact.label}
              </button>
            </li>
          ))}
          {found.length === 0 && (
            <li className="px-1.5 py-1 type-label text-muted-foreground">
              No fact has that name
            </li>
          )}
        </ul>
      </PopoverContent>
    </Popover>
  )
}
