import type { KeyboardEvent } from "react"

import { Icon } from "@/components/icons/icon"
import { StatusWord } from "@/components/status-word"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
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
 * there. Values are never cut: a long one wraps. With `onFind`, a sparkle
 * button, "Find a source", takes the word's place while the row is pointed
 * at or holds keyboard focus (always on a touch screen), and the key F in
 * the row does the same.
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
  unknown,
  onFind,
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
  /** For several sections together: how many have it Unknown ("2 of 4 Unknown"). */
  unknown?: string
  /** Asks the Agent to find a source for this fact. */
  onFind?: () => void
  className?: string
}) {
  const word = meta ? (
    <span
      className={cn(
        "shrink-0 type-micro whitespace-nowrap",
        tone === "muted" && "text-muted-foreground",
        tone === "proposed" && "text-state-proposed",
        tone === "action" && "text-link",
        onFind &&
          "group-hover/row:hidden group-has-[:focus-visible]/row:hidden [@media(hover:none)]:hidden"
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
        className="min-w-0 rounded-sm text-left type-label break-words text-link outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/50"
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
      <span
        className={cn(
          "flex min-w-0 flex-1 items-center gap-1.5",
          unknown && "flex-wrap gap-y-0"
        )}
      >
        {shown}
        {unknown && " "}
        {unknown && <StatusWord kind="unknown">{unknown}</StatusWord>}
        {notice !== undefined && <WarningMark why={notice} />}
      </span>
      {/* A space, so the value and the word read apart (the row's name). */}
      {!onMeta && word && " "}
      {!onMeta && word}
    </>
  )
  const find = (event: KeyboardEvent) => {
    if (!onFind || event.key.toLowerCase() !== "f") return
    if (event.metaKey || event.ctrlKey || event.altKey) return
    if (event.target instanceof HTMLInputElement) return
    event.preventDefault()
    onFind()
  }
  return (
    <div
      data-open={open || undefined}
      onKeyDown={onFind ? find : undefined}
      className={cn("group/row flex min-h-6 items-start gap-1.5", className)}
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
              unknown,
              onMeta ? undefined : meta,
            ]
              .filter(Boolean)
              .join(" ")}
            onClick={onOpen}
            className="-my-1 -ml-1.75 flex min-h-6 min-w-0 flex-1 items-center gap-1.5 rounded-lg py-1 pl-1.75 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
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
            className={cn(
              // A flex box, so the button is as tall as its word: a block
              // takes the row's taller line and the row grew, then shrank
              // when hover swapped the word for the Find button.
              "flex shrink-0 items-center rounded-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/50",
              onFind &&
                "group-hover/row:hidden group-has-[:focus-visible]/row:hidden [@media(hover:none)]:hidden"
            )}
          >
            {word}
          </button>
        )}
        {onFind && (
          <Tooltip>
            <TooltipTrigger
              render={
                <button
                  type="button"
                  aria-label={`Find a source for ${label}`}
                  aria-keyshortcuts="F"
                  onClick={onFind}
                  className="-my-0.5 -mr-1 hidden size-5 shrink-0 items-center justify-center rounded-md text-state-proposed outline-none group-hover/row:flex group-has-[:focus-visible]/row:flex hover:bg-hover focus-visible:ring-2 focus-visible:ring-ring/50 [@media(hover:none)]:flex"
                />
              }
            >
              <Icon name="ask" className="size-3.5" />
            </TooltipTrigger>
            <TooltipContent>Find a source (F)</TooltipContent>
          </Tooltip>
        )}
      </div>
    </div>
  )
}
