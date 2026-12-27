import { useState, type ReactElement } from "react"

import { TypeBadge } from "@/components/type-badge"
import { PickItem } from "@/components/pick-item"
import { SearchBox } from "@/components/search-box"
import { EmptyState } from "@/components/empty-state"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { onPickKeys } from "@/lib/pick-keys"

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
        onKeyDown={onPickKeys}
        align="start"
        className="w-55 gap-1 p-1.5"
      >
        <SearchBox
          aria-label="Search facts"
          placeholder="Search facts"
          value={find}
          onChange={(event) => setFind(event.target.value)}
        />
        <ul aria-label="Facts" className="flex flex-col">
          {found.map((fact) => (
            <li key={fact.key}>
              <PickItem
                onClick={() => {
                  onPick(fact)
                  setOpen(false)
                  setFind("")
                }}
                lead={
                  <span className="flex w-6 shrink-0 justify-center">
                    <TypeBadge
                      type={
                        fact.type === "number" || fact.type === "year"
                          ? "number"
                          : "text"
                      }
                    />
                  </span>
                }
              >
                {fact.label}
              </PickItem>
            </li>
          ))}
          {found.length === 0 && (
            <li>
              <EmptyState
                kind="no-matches"
                query={find}
                className="px-1.75 py-1 type-label"
              />
            </li>
          )}
        </ul>
      </PopoverContent>
    </Popover>
  )
}
