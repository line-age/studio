import { Icon } from "@/components/icons/icon"
import { fieldGroupBox } from "@/components/ui/field-box"
import { cn } from "@/lib/utils"

/**
 * The table's search (Figma SearchField, `13:1029`): opens in the bar in
 * place of the search button and narrows the rows by name or code as the
 * person types. It is one more filter. Esc, or the cross, closes it.
 */
export function SearchField({
  value,
  onChange,
  onClose,
  placeholder = "Search by name or code",
}: {
  /** What is typed. */
  value: string
  onChange: (value: string) => void
  /** Clears the search and puts the button back. */
  onClose: () => void
  /** The words shown while it is empty. */
  placeholder?: string
}) {
  return (
    <div
      className={cn(
        fieldGroupBox,
        "flex h-control-xs w-50 min-w-0 items-center gap-1.5 pr-1.75 pl-2"
      )}
    >
      <Icon name="search" className="size-3.5 text-foreground" />
      <input
        // Opened by a press of its own button: the cursor goes in at once.
        autoFocus
        type="search"
        aria-label="Search sections"
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault()
            onClose()
          }
        }}
        className="min-w-0 flex-1 bg-transparent type-label text-strong-foreground outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
      />
      <button
        type="button"
        aria-label="Close the search"
        onClick={onClose}
        className="flex size-4 shrink-0 items-center justify-center rounded-sm text-foreground hover:bg-hover focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <Icon name="close" className="size-3" />
      </button>
    </div>
  )
}
