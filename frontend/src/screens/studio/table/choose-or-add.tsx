import { useState, type ReactElement } from "react"

import { Icon } from "@/components/icons/icon"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"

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
  const item =
    "flex h-6.5 w-full items-center gap-2 rounded-md px-1.5 text-left type-label text-strong-foreground outline-none hover:bg-hover focus-visible:bg-hover"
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
        align="start"
        className="w-60 gap-1 rounded-xl p-1.5 shadow-float"
      >
        <input
          aria-label={label}
          placeholder="Type a new name to add it"
          value={text}
          onChange={(event) => setText(event.target.value)}
          className="h-control-xs rounded-lg bg-input px-2 type-label text-strong-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
        />
        <ul
          aria-label="Choices"
          className="flex max-h-60 flex-col overflow-auto"
        >
          {found.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                className={item}
                onClick={done(() => onChoose(c.id))}
              >
                <span className="min-w-0 flex-1 truncate">{c.label}</span>
                {c.id === chosen && (
                  <Icon name="check" className="size-4 text-primary" />
                )}
              </button>
            </li>
          ))}
          {typed !== "" && !exact && (
            <li>
              <button
                type="button"
                className={item}
                onClick={done(() => onAdd(typed))}
              >
                <Icon name="plus" className="size-4" />
                Add “{typed}”
              </button>
            </li>
          )}
          {typed === "" && chosen !== null && (
            <li className="border-t border-border-subtle pt-1">
              <button type="button" className={item} onClick={done(onNone)}>
                {none}
              </button>
            </li>
          )}
        </ul>
      </PopoverContent>
    </Popover>
  )
}
