import { Icon } from "@/components/icons/icon"
import { formatCount } from "@/data/derive"
import { cn } from "@/lib/utils"

/**
 * A heading in the left list that folds what is under it (Figma
 * GroupLabel, `4:123`): a chevron, the name and how many it holds. Named
 * ListGroup here: GroupLabel is the label above a group of controls.
 */
export function ListGroup({
  label,
  count,
  open,
  onToggle,
  controls,
}: {
  label: string
  count: number
  /** What is under it shows. */
  open: boolean
  onToggle: () => void
  /** The id of what it folds. */
  controls: string
}) {
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={controls}
      onClick={onToggle}
      className="flex h-7 w-full items-center gap-1.5 rounded-lg px-1.75 text-left text-muted-foreground outline-none hover:bg-hover focus-visible:ring-2 focus-visible:ring-ring/50"
    >
      <Icon
        name="chevron-down"
        className={cn(
          "size-3 shrink-0 transition-transform duration-150 motion-reduce:transition-none",
          !open && "-rotate-90"
        )}
      />
      <span className="min-w-0 flex-1 truncate type-label">{label}</span>
      <span className="shrink-0 type-meta">{formatCount(count)}</span>
    </button>
  )
}
