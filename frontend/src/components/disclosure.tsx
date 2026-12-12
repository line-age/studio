import { Icon } from "@/components/icons/icon"

/**
 * The chevron at the start of a row that opens under it (a pipeline in the
 * list, a section in the tree). One look and one behaviour for both: a
 * button that says whether the row is open, skipped by Tab because the row
 * takes the keys (ArrowRight and ArrowLeft, through `disclosureKey` in
 * `lib/roving`), as the row's box does.
 */
export function Disclosure({
  expanded,
  onToggle,
  label,
}: {
  /** Open: the chevron points down. */
  expanded: boolean
  /** Opens or closes the row. The click does not reach the row. */
  onToggle: () => void
  /** What opens, as the group under the row is named: "Claims of Alder to Birch". */
  label: string
}) {
  return (
    <button
      type="button"
      aria-expanded={expanded}
      aria-label={label}
      tabIndex={-1}
      // Focus stays where it was: the row, not its chevron, takes the keys.
      onMouseDown={(event) => event.preventDefault()}
      onClick={(event) => {
        event.stopPropagation()
        onToggle()
      }}
      className="-m-1 flex cursor-default rounded-sm p-1 text-muted-foreground transition-colors duration-100 hover:text-foreground"
    >
      <Icon
        name={expanded ? "chevron-down" : "chevron-right"}
        className="size-3.5"
      />
    </button>
  )
}
