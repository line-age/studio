import { Icon } from "@/components/icons/icon"
import { StatusWord } from "@/components/status-word"
import { Switch } from "@/components/ui/switch"
import type { BlockOf } from "@/data/agent/widget-spec"
import { plural } from "@/data/derive"

/** The facts a value of which is Unknown on sections the filter leaves out. */
interface UnknownNote {
  /** The fact as its condition reads: "Diameter". */
  fact: string
  /** How many sections are Unknown on it and pass every other condition. */
  count: number
}

/**
 * A filter's conditions (Figma `121:246`): each a fact, how it compares and a
 * value, read as a sentence and removable; "Add a condition"; then a share
 * bar and how many pass. An Unknown value is the orange word; a condition
 * with no value ("has a claim waiting for review") draws no value chip. With
 * `unknownNote`, a band says how many sections are Unknown on that fact and
 * are left out, with a switch to keep them; without it, the tool's own
 * Unknown switch, when it sends one.
 */
export function ConditionsBlock({
  block,
  unknownNote,
  onRemove,
  onAdd,
  onUnknown,
}: {
  block: BlockOf<"conditions">
  /** The Unknown band: which fact, and on how many sections. */
  unknownNote?: UnknownNote
  /** Takes the condition at this place off. */
  onRemove?: (index: number) => void
  /** Starts a new condition. */
  onAdd?: () => void
  /** Turns the Unknown switch. */
  onUnknown?: (kept: boolean) => void
}) {
  const share = block.of > 0 ? Math.min(1, block.shown / block.of) : 0
  const kept = block.unknown === "kept"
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
            ) : c.value === "" ? null : (
              <span className="min-w-0 truncate rounded-sm bg-input px-1.5 py-0.5 type-label text-foreground">
                {c.value}
              </span>
            )}
            <span className="flex-1" />
            {onRemove ? (
              <button
                type="button"
                aria-label={`Remove ${[c.fact, c.comparison, c.value ?? "Unknown"].filter(Boolean).join(" ")}`}
                onClick={() => onRemove(i)}
                className="shrink-0 rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
              >
                <Icon name="close" className="size-3" />
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      {unknownNote ? (
        <div className="flex flex-col gap-1.5 rounded-md bg-band p-2">
          <p className="flex flex-wrap items-center gap-1 type-label text-foreground">
            {unknownNote.fact} is <StatusWord kind="unknown" /> on{" "}
            {plural(unknownNote.count, "section")}
          </p>
          <p className="type-micro text-muted-foreground">
            {kept
              ? "They are kept in: each could still match."
              : "They are left out: a filter never guesses. Keep them in to see what could still match."}
          </p>
          <label className="flex items-center gap-2 type-label text-foreground">
            <span className="flex-1">
              Keep sections with Unknown {unknownNote.fact.toLocaleLowerCase()}
            </span>
            <Switch checked={kept} onCheckedChange={(on) => onUnknown?.(on)} />
          </label>
        </div>
      ) : block.unknown ? (
        <label className="flex items-center gap-2 type-label text-foreground">
          <span className="flex-1">Keep sections whose value is Unknown</span>
          <Switch checked={kept} onCheckedChange={(on) => onUnknown?.(on)} />
        </label>
      ) : null}
      {onAdd ? (
        <button
          type="button"
          onClick={onAdd}
          className="self-start rounded-sm type-label text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          + Add a condition
        </button>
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
        {plural(block.shown, "section")}
        {block.note ? ` · ${block.note}` : ""}
      </p>
    </div>
  )
}
