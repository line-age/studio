import { Icon, type IconName } from "@/components/icons/icon"
import type { BlockOf } from "@/data/agent/widget-spec"

const ICON: Record<BlockOf<"context">["things"][number]["kind"], IconName> = {
  selection: "tool-select",
  view: "focus",
  editions: "layers",
}

/**
 * What goes with the next question (Figma `122:291`, "Context for this
 * chat"): the selection, and (not decided by the owner) the map's view and
 * the editions shown. Each can be taken off; more can be picked on the map.
 */
export function ContextBlock({
  block,
  onRemove,
  onPick,
}: {
  block: BlockOf<"context">
  /** Takes a thing off, by its id. */
  onRemove?: (id: string) => void
  /** Picks more on the map. */
  onPick?: () => void
}) {
  return (
    <div className="flex flex-col gap-2 px-2.5">
      <ul className="flex flex-col gap-2">
        {block.things.map((thing) => (
          <li key={thing.id} className="flex items-start gap-2">
            <Icon
              name={ICON[thing.kind]}
              className="mt-0.5 text-muted-foreground"
            />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="flex items-baseline gap-1.5 type-label">
                <span className="text-muted-foreground">{thing.label}</span>
                <span className="truncate type-label-strong text-strong-foreground">
                  {thing.value}
                </span>
              </span>
              {thing.note ? (
                <span className="type-micro text-muted-foreground">
                  {thing.note}
                </span>
              ) : null}
            </span>
            {onRemove ? (
              <button
                type="button"
                aria-label={`Take off ${thing.label}`}
                onClick={() => onRemove(thing.id)}
                className="mt-0.5 shrink-0 rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
              >
                <Icon name="close" className="size-3" />
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      {onPick ? (
        <button
          type="button"
          onClick={onPick}
          className="flex items-center gap-1 self-start rounded-sm type-label text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          <Icon name="plus" className="size-3" />
          Pick on the map
        </button>
      ) : null}
    </div>
  )
}
