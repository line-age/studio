import { useState, type ComponentProps, type KeyboardEvent } from "react"
import { Autocomplete } from "@base-ui/react/autocomplete"

import { Input } from "@/components/ui/input"
import { popupBox } from "@/components/ui/popup-box"
import { cn } from "@/lib/utils"

const same = (a: string, b: string) =>
  a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase()

/**
 * A text field that offers values already used, in a list under it the width
 * of the field. Anything can be typed; the list narrows as it is, and goes once
 * the whole of one is typed. A press, or
 * the arrow keys and Enter, takes one. Enter and Escape reach the field's own
 * keys only when the list does not use them itself.
 */
export function SuggestInput({
  value,
  suggestions,
  label,
  onValueChange,
  onKeyDown,
  ...props
}: Omit<
  ComponentProps<typeof Input>,
  "value" | "defaultValue" | "onChange" | "list" | "type"
> & {
  value: string
  /** The values already used. */
  suggestions: readonly string[]
  /** The list's spoken name: "Owner". */
  label: string
  onValueChange: (value: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [lit, setLit] = useState(false)
  const [typing, setTyping] = useState(false)
  const held = suggestions.some((item) => same(item, value))
  const offered = suggestions.filter(
    (item) =>
      held ||
      item.toLocaleLowerCase().includes(value.trim().toLocaleLowerCase())
  )
  const shown = open && offered.length > 0 && !(held && typing)
  const keys = (event: KeyboardEvent<HTMLInputElement>) => {
    const listTakesIt =
      shown && (event.key === "Escape" || (event.key === "Enter" && lit))
    if (!listTakesIt) onKeyDown?.(event)
  }
  return (
    <Autocomplete.Root
      items={suggestions}
      value={value}
      onValueChange={(next, { reason }) => {
        setTyping(reason === "input-change")
        onValueChange(next)
      }}
      open={shown}
      onOpenChange={(next, { reason }) => {
        setOpen(next)
        if (reason !== "input-change") setTyping(false)
        if (!next) setLit(false)
      }}
      onItemHighlighted={(item) => setLit(item !== undefined)}
      openOnInputClick
      filteredItems={offered}
    >
      <Autocomplete.Input
        render={<Input {...props} onKeyDown={keys} />}
        disabled={props.disabled}
      />
      <Autocomplete.Portal>
        <Autocomplete.Positioner
          align="start"
          sideOffset={4}
          className="ui-positioner isolate z-50"
        >
          <Autocomplete.Popup
            data-slot="suggest-content"
            onMouseDown={(event) => event.preventDefault()}
            className={cn(
              popupBox,
              "max-h-[min(15rem,var(--available-height))] w-[calc(var(--anchor-width)/var(--ui-scale))] min-w-36 overflow-y-auto"
            )}
          >
            <Autocomplete.List aria-label={label} className="p-1">
              {(item: string) => (
                <Autocomplete.Item
                  key={item}
                  value={item}
                  className="flex h-6.5 cursor-default items-center rounded-md px-1.75 type-label text-strong-foreground outline-none select-none data-highlighted:bg-hover"
                >
                  <span className="truncate">{item}</span>
                </Autocomplete.Item>
              )}
            </Autocomplete.List>
          </Autocomplete.Popup>
        </Autocomplete.Positioner>
      </Autocomplete.Portal>
    </Autocomplete.Root>
  )
}
