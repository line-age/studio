import type { KeyboardEvent } from "react"

import { AgentIcon } from "@/components/agent-icon"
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
 * One fact in Details (Figma AttributeRow, `8:459`): the label, a box with
 * the value, and a quiet word at its end. With `onEdit` the box is the darker
 * one and a press edits the value; without, it is the lighter one: the value
 * is read from somewhere else (the owner, 2026-12-26). The value is the fact as it
 * holds now; null is Unknown, the orange word. The word at the end is a
 * source count, "worked out" or "from pipeline" (muted), "1 proposed"
 * (purple), or one blue action ("Search", "Hide · 2 claims"). A row with
 * claims opens in place (`onOpen`, `open`): the whole box is its button, or
 * the word alone where a press on the value edits. A number's unit (`unit`)
 * stands in a box of its own beside it.
 * A value that is a link (`onLink`, a section's Pipeline) is blue and goes
 * there. Values are never cut: a long one wraps. With `onFind`, a sparkle
 * button, "Find a source", takes the word's place while the row is pointed
 * at or holds keyboard focus (always on a touch screen), and the key F in
 * the row does the same. Its room is kept, so the row never moves.
 */
export function AttributeRow({
  label,
  value,
  meta,
  tone = "muted",
  onMeta,
  onOpen,
  onEdit,
  unit,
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
  /** Edits the value in place; "unit" when its unit was pressed. */
  onEdit?: (part?: "unit") => void
  /** The number's unit, in a box of its own; only with `onEdit`. */
  unit?: string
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
  const sourcesApart = Boolean(onEdit && onOpen && meta && !onMeta)
  const press = onEdit ? () => onEdit() : onOpen
  const inWordsPlace = Boolean(onFind && meta && !sourcesApart)
  const swaps =
    inWordsPlace &&
    "group-hover/row:opacity-0 group-has-[:focus-visible]/row:opacity-0 [@media(hover:none)]:opacity-0"
  const word = meta ? (
    <span
      className={cn(
        "shrink-0 type-micro whitespace-nowrap",
        tone === "muted" && "text-muted-foreground",
        tone === "proposed" && "text-state-proposed",
        tone === "action" && "text-link",
        swaps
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
      {!onMeta && !sourcesApart && word && " "}
      {!onMeta && !sourcesApart && word}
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
      className={cn(
        "group/row flex min-h-control-sm items-start gap-1.5",
        className
      )}
    >
      <span className="flex min-h-control-sm w-18 shrink-0 items-center type-label text-foreground">
        {label}
      </span>
      <div
        className={cn(
          "relative flex min-h-control-sm min-w-0 flex-1 items-center gap-1.5 rounded-md border border-transparent px-2 py-1 transition-colors duration-100",
          open ? "bg-primary-subtle" : onEdit ? "bg-input" : "bg-band",
          press && !onLink && "hover:border-border"
        )}
      >
        {press && !onLink ? (
          <button
            type="button"
            aria-expanded={onEdit ? undefined : open}
            aria-label={[
              `${label}:`,
              value ?? "Unknown",
              unit,
              unknown,
              onMeta || sourcesApart ? undefined : meta,
            ]
              .filter(Boolean)
              .join(" ")}
            onClick={press}
            className="-my-1 -ml-2 flex min-h-6.5 min-w-0 flex-1 items-center gap-1.5 rounded-md py-1 pl-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            {body}
          </button>
        ) : (
          body
        )}
        {onMeta && (
          <button
            type="button"
            tabIndex={inWordsPlace ? -1 : undefined}
            onClick={onMeta}
            className={cn(
              // A flex box, so the button is as tall as its word: a block
              // takes the row's taller line and the row grew, then shrank
              // when hover swapped the word for the Find button.
              "flex shrink-0 items-center rounded-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/50",
              swaps
            )}
          >
            {word}
          </button>
        )}
        {sourcesApart && (
          <button
            type="button"
            aria-expanded={open}
            aria-label={`${label}, ${meta}`}
            onClick={onOpen}
            className="order-last flex shrink-0 items-center rounded-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/50"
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
                  className={cn(
                    "pointer-events-none flex size-5 shrink-0 items-center justify-center rounded-md text-state-proposed opacity-0 outline-none group-hover/row:pointer-events-auto group-hover/row:opacity-100 group-has-[:focus-visible]/row:pointer-events-auto group-has-[:focus-visible]/row:opacity-100 hover:bg-hover focus-visible:ring-2 focus-visible:ring-ring/50 [@media(hover:none)]:pointer-events-auto [@media(hover:none)]:opacity-100",
                    inWordsPlace
                      ? "absolute top-1/2 right-1 -translate-y-1/2"
                      : "-my-0.5 -mr-1"
                  )}
                />
              }
            >
              <AgentIcon className="size-3.5" />
            </TooltipTrigger>
            <TooltipContent>Find a source (F)</TooltipContent>
          </Tooltip>
        )}
      </div>
      {unit && onEdit && (
        <button
          type="button"
          aria-label={`Unit of ${label}: ${unit}`}
          onClick={() => onEdit("unit")}
          className={cn(
            "flex min-h-control-sm w-14 shrink-0 items-center justify-between rounded-md border border-transparent px-2 type-label text-strong-foreground transition-colors duration-100 outline-none hover:border-border focus-visible:ring-2 focus-visible:ring-ring/50",
            open ? "bg-primary-subtle" : "bg-input"
          )}
        >
          {unit}
          <Icon
            name="chevron-down"
            className="size-3.5 text-muted-foreground"
          />
        </button>
      )}
    </div>
  )
}
