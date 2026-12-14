import { Checkbox } from "@/components/ui/checkbox"
import type { BlockOf } from "@/data/agent/widget-spec"

/**
 * Rows to tick, each with what it is and a note (Figma `122:291`, "Places
 * along the line"): the places a search will use. Ticking changes only what
 * is used next.
 */
export function TickListBlock({
  block,
  onTick,
}: {
  block: BlockOf<"ticks">
  /** A row ticked or unticked, by its id. */
  onTick?: (id: string, ticked: boolean) => void
}) {
  return (
    <ul className="flex flex-col gap-2 px-2.5">
      {block.items.map((item) => (
        <li key={item.id}>
          <label className="flex items-center gap-2">
            <Checkbox
              checked={item.ticked}
              onCheckedChange={(on) => onTick?.(item.id, on === true)}
            />
            <span className="type-label-strong text-strong-foreground">
              {item.label}
            </span>
            <span className="type-micro text-muted-foreground">
              {item.kind}
            </span>
            <span className="flex-1" />
            {item.note ? (
              <span className="type-micro text-muted-foreground">
                {item.note}
              </span>
            ) : null}
          </label>
        </li>
      ))}
    </ul>
  )
}
