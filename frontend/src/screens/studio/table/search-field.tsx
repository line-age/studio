import { SearchBox } from "@/components/search-box"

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
    <SearchBox
      // Opened by a press of its own button: the cursor goes in at once.
      autoFocus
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
      onClose={onClose}
      className="w-50 shrink animate-in duration-150 ease-out fade-in-0"
    />
  )
}
