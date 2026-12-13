import { StatusWord } from "@/components/status-word"
import { WarningMark } from "@/components/warning-mark"
import { cn } from "@/lib/utils"

/**
 * One fact in Details (Figma AttributeRow, `8:459`): the label, a grey field
 * with the value, and a quiet word at its end. The value is the fact as it
 * holds now; null is Unknown, the orange word. The word at the end is a
 * source count, "worked out" or "from pipeline" (muted), "1 proposed"
 * (purple), or one blue action ("Search", "Hide · 2 claims"). A row with
 * claims opens in place (`onOpen`, `open`): the whole field is its button.
 * A value that is a link (`onLink`, a section's Pipeline) is blue and goes
 * there. Values are never cut: a long one wraps.
 */
export function AttributeRow({
  label,
  value,
  meta,
  tone = "muted",
  onMeta,
  onOpen,
  open = false,
  onLink,
  notice,
  className,
}: {
  label: string
  /** The value that holds now; null is Unknown. */
  value: string | null
  /** The quiet word at the field's end. */
  meta?: string
  /** How the word reads: muted, a proposal (purple) or an action (blue). */
  tone?: "muted" | "proposed" | "action"
  /** Makes the word a button of its own: the action it names. */
  onMeta?: () => void
  /** Opens the row in place to its claims; a second press closes it. */
  onOpen?: () => void
  /** The row is open: its claims show under it. */
  open?: boolean
  /** The value is a link to another thing. */
  onLink?: () => void
  /** Why the value needs checking, in one sentence: shows the warning icon. */
  notice?: string
  className?: string
}) {
  const word = meta ? (
    <span
      className={cn(
        "shrink-0 type-micro whitespace-nowrap",
        tone === "muted" && "text-muted-foreground",
        tone === "proposed" && "text-state-proposed",
        tone === "action" && "type-micro-strong text-link"
      )}
    >
      {meta}
    </span>
  ) : null
  const shown =
    value === null ? (
      <StatusWord kind="unknown" />
    ) : onLink ? (
      <button
        type="button"
        onClick={onLink}
        className="min-w-0 rounded-sm text-left type-label break-words text-link outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        {value}
      </button>
    ) : (
      <span className="min-w-0 type-label break-words text-strong-foreground">
        {value}
      </span>
    )
  const body = (
    <>
      <span className="flex min-w-0 flex-1 items-center gap-1.5">
        {shown}
        {notice !== undefined && <WarningMark why={notice} />}
      </span>
      {/* A space, so the value and the word read apart (the row's name). */}
      {!onMeta && word && " "}
      {!onMeta && word}
    </>
  )
  return (
    <div
      data-open={open || undefined}
      className={cn("flex min-h-6 items-start gap-1.5", className)}
    >
      <span className="flex min-h-6 w-16 shrink-0 items-center type-label text-foreground">
        {label}
      </span>
      <div className="flex min-h-6 min-w-0 flex-1 items-center gap-1.5 rounded-lg bg-input px-1.75 py-1">
        {onOpen && !onLink ? (
          <button
            type="button"
            aria-expanded={open}
            aria-label={[
              `${label}:`,
              value ?? "Unknown",
              onMeta ? undefined : meta,
            ]
              .filter(Boolean)
              .join(" ")}
            onClick={onOpen}
            className="-my-1 -ml-1.75 flex min-h-6 min-w-0 flex-1 items-center gap-1.5 rounded-lg py-1 pl-1.75 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {body}
          </button>
        ) : (
          body
        )}
        {onMeta && (
          <button
            type="button"
            onClick={onMeta}
            className="shrink-0 rounded-sm outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {word}
          </button>
        )}
      </div>
    </div>
  )
}
