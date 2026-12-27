import type { ComponentProps } from "react"

import { Icon } from "@/components/icons/icon"
import { RemoveButton } from "@/components/remove-button"
import { fieldGroupBox } from "@/components/ui/field-box"
import { cn } from "@/lib/utils"

/**
 * Every box a person types in to find something: the magnifier, the words
 * and, with `onClose`, a × that puts the search away. The box of every field
 * (`field-box.ts`), so a search looks the same in the list, the table, a
 * picker and on the map. Esc is its owner's, through `onKeyDown`.
 */
export function SearchBox({
  onClose,
  className,
  ...props
}: Omit<ComponentProps<"input">, "type"> & {
  /** What is searched, spoken. */
  "aria-label": string
  /** Puts the search away; shows the ×. */
  onClose?: () => void
  /** On the box, not the input: its width. */
  className?: string
}) {
  return (
    <div
      className={cn(
        fieldGroupBox,
        "flex h-control-xs w-full min-w-0 shrink-0 items-center gap-1.5 px-2 has-disabled:opacity-50",
        className
      )}
    >
      <Icon name="search" className="size-3.5 text-muted-foreground" />
      <input
        type="search"
        autoComplete="off"
        spellCheck={false}
        className="min-w-0 flex-1 bg-transparent type-label text-strong-foreground outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed [&::-webkit-search-cancel-button]:hidden"
        {...props}
      />
      {onClose && <RemoveButton label="Close the search" onClick={onClose} />}
    </div>
  )
}
