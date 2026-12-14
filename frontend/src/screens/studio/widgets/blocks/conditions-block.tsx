import { Icon } from "@/components/icons/icon"
import { StatusWord } from "@/components/status-word"
import { Switch } from "@/components/ui/switch"
import type { BlockOf } from "@/data/agent/widget-spec"

/**
 * A filter's conditions (Figma `121:246`): each a fact, how it compares and a
 * value, removable; "Add a condition"; then a share bar and how many pass.
 * An Unknown value is the orange word. The Unknown switch, when the tool
 * sends one, says whether a section whose value is Unknown passes (not
 * decided by the owner).
 */
export function ConditionsBlock({
  block,
  onRemove,
  onAdd,
  onUnknown,
}: {
  block: BlockOf<"conditions">
  /** Takes the condition at this place off. */
  onRemove?: (index: number) => void
  /** Starts a new condition. */
  onAdd?: () => void
  /** Turns the Unknown switch. */
  onUnknown?: (kept: boolean) => void
}) {
  const share = block.of > 0 ? Math.min(1, block.shown / block.of) : 0
  return (
    <div className="flex flex-col gap-2 px-2.5">
      <ul className="flex flex-col gap-2">
        {block.conditions.map((c, i) => (
          <li key={`${c.fact}-${i}`} className="flex items-center gap-1.5">
            <span className="rounded-sm bg-primary-subtle px-1.5 py-0.5 type-label-strong text-strong-foreground">
              {c.fact}
            </span>
            <span className="type-label text-muted-foreground">
              {c.comparison}
            </span>
            {c.value === null ? (
              <StatusWord kind="unknown" className="type-label" />
            ) : (
              <span className="min-w-0 truncate rounded-sm bg-input px-1.5 py-0.5 type-label text-foreground">
                {c.value}
              </span>
            )}
            <span className="flex-1" />
            {onRemove ? (
              <button
                type="button"
                aria-label={`Remove ${c.fact} ${c.comparison} ${c.value ?? "Unknown"}`}
                onClick={() => onRemove(i)}
                className="shrink-0 rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
              >
                <Icon name="close" className="size-3" />
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      {onAdd ? (
        <button
          type="button"
          onClick={onAdd}
          className="self-start rounded-sm type-label text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          + Add a condition
        </button>
      ) : null}
      {block.unknown ? (
        <label className="flex items-center gap-2 type-label text-foreground">
          <span className="flex-1">Keep sections whose value is Unknown</span>
          <Switch
            checked={block.unknown === "kept"}
            onCheckedChange={(on) => onUnknown?.(on)}
          />
        </label>
      ) : null}
      <div
        role="meter"
        aria-label="Sections that pass"
        aria-valuemin={0}
        aria-valuemax={block.of}
        aria-valuenow={block.shown}
        className="h-1 w-full overflow-hidden rounded-full bg-input"
      >
        <div
          className="h-full rounded-full bg-primary transition-[width] duration-200 ease-out"
          style={{ width: `${share * 100}%` }}
        />
      </div>
      <p className="type-micro text-muted-foreground">
        {block.shown.toLocaleString("en-GB")} of{" "}
        {block.of.toLocaleString("en-GB")} sections
        {block.note ? ` · ${block.note}` : ""}
      </p>
    </div>
  )
}
