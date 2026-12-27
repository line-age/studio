import { useState, type ReactElement } from "react"

import { Icon } from "@/components/icons/icon"
import { PickItem } from "@/components/pick-item"
import { SearchBox } from "@/components/search-box"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { onPickKeys } from "@/lib/pick-keys"

/**
 * Choose a value, or type a new one to add it (Figma ChooseOrAdd,
 * `13:1525`): the table's way to put a section in a pipeline, move it to
 * another, make a new one or take it out of any.
 */
export function ChooseOrAdd({
  trigger,
  label,
  choices,
  chosen,
  none,
  onChoose,
  onAdd,
  onNone,
}: {
  /** What opens it: the cell. */
  trigger: ReactElement
  /** The search box's spoken name. */
  label: string
  /** Every value to choose from, by id. */
  choices: readonly { id: string; label: string }[]
  /** The value held now; null for none. */
  chosen: string | null
  /** The choice that holds no value: "In no pipeline". */
  none: string
  onChoose: (id: string) => void
  /** Adds the typed name as a new value. */
  onAdd: (name: string) => void
  onNone: () => void
}) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState("")
  const typed = text.trim()
  const found = choices.filter((c) =>
    c.label.toLocaleLowerCase().includes(typed.toLocaleLowerCase())
  )
  const exact = choices.some(
    (c) => c.label.toLocaleLowerCase() === typed.toLocaleLowerCase()
  )
  const done = (act: () => void) => () => {
    act()
    setOpen(false)
    setText("")
  }
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) setText("")
      }}
    >
      <PopoverTrigger render={trigger} />
      <PopoverContent
        aria-label={label}
        onKeyDown={onPickKeys}
        align="start"
        className="w-60 gap-1 p-1.5"
      >
        <SearchBox
          aria-label={label}
          placeholder="Type a new name to add it"
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <ul
          aria-label="Choices"
          className="flex max-h-60 flex-col overflow-auto"
        >
          {found.map((c) => (
            <li key={c.id}>
              <PickItem
                chosen={c.id === chosen}
                onClick={done(() => onChoose(c.id))}
              >
                {c.label}
              </PickItem>
            </li>
          ))}
          {typed !== "" && !exact && (
            <li>
              <PickItem
                lead={<Icon name="plus" />}
                onClick={done(() => onAdd(typed))}
              >
                Add “{typed}”
              </PickItem>
            </li>
          )}
          {typed === "" && chosen !== null && (
            <li className="border-t border-border-subtle pt-1">
              <PickItem onClick={done(onNone)}>{none}</PickItem>
            </li>
          )}
        </ul>
      </PopoverContent>
    </Popover>
  )
}
