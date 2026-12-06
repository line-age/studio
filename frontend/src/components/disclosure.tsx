import { Icon } from "@/components/icons/icon"

/**
 * The chevron at the start of a row that opens under it (a pipeline in the
 * list, a section in the tree). One look and one behaviour for both; the
 * row's arrow keys go through `disclosureKey` in `lib/roving`.
 */
export function Disclosure({
  expanded,
  onToggle,
}: {
  /** Open: the chevron points down. */
  expanded: boolean
  /** Opens or closes the row. The click does not reach the row. */
  onToggle: () => void
}) {
  return (
    <span
      aria-hidden="true"
      onClick={(event) => {
        event.stopPropagation()
        onToggle()
      }}
      className="-m-1 flex p-1 text-muted-foreground"
    >
      <Icon
        name={expanded ? "chevron-down" : "chevron-right"}
        className="size-3.5"
      />
    </span>
  )
}
