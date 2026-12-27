import { useId, useState, type ReactNode } from "react"

import { Icon, type IconName } from "@/components/icons/icon"
import { Chevron } from "@/components/chevron"
import { Unfold } from "@/components/unfold"
import { cn } from "@/lib/utils"

/**
 * What the Agent did (Figma DoneLine, `8:861`): an icon, one grey sentence,
 * at most one word on the right. A line with `details` opens to them (what a
 * search was given, what it read, a passage). The icon is the tool's that
 * made the line (Figma `127:244`): the sparkle when no tool did. Never the
 * app mark.
 */
export function DoneLine({
  sentence,
  icon = "ask",
  word,
  details,
  defaultOpen = false,
  failed = false,
  children,
}: {
  /** One sentence, in grey: "Showing Unplaced · 41 sections". */
  sentence: ReactNode
  /**
   * The icon of the tool that made the line (`tool-words.ts`): ask (the
   * sparkle) by default, for what it read or changed in the view; map for a
   * search; filter, colour, chart, journal and the rest for their tools.
   */
  icon?: IconName
  /** At most one word on the right: a `DoneAction` or a `DoneMark`. */
  word?: ReactNode
  /** What the line opens to; with it the sentence is a button. */
  details?: ReactNode
  /** Opens with its details showing. */
  defaultOpen?: boolean
  /** A step that failed: its icon in the rejected red (Figma `127:801`). */
  failed?: boolean
  /** Shown under the line whatever it is: a legend. */
  children?: ReactNode
}) {
  const [open, setOpen] = useState(defaultOpen)
  const detailsId = useId()
  return (
    <div className="flex w-full flex-col">
      <div className="flex w-full items-start gap-2">
        <Icon
          name={icon}
          className={cn(
            "mt-0 size-4 shrink-0",
            failed ? "text-destructive" : "text-muted-foreground"
          )}
        />
        {details ? (
          <>
            <button
              type="button"
              aria-expanded={open}
              aria-controls={open ? detailsId : undefined}
              onClick={() => setOpen((o) => !o)}
              className="flex min-w-0 items-center gap-1 rounded-sm text-left type-label text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              <span className="min-w-0 break-words">{sentence}</span>
              <Chevron open={open} className="size-3" />
            </button>
            <span className="flex-1" />
          </>
        ) : (
          <p className="min-w-0 flex-1 type-label break-words text-muted-foreground">
            {sentence}
          </p>
        )}
        {word && <span className="shrink-0">{word}</span>}
      </div>
      {details && (
        <Unfold open={open}>
          <div id={detailsId} className="pt-1">
            {details}
          </div>
        </Unfold>
      )}
      {children && (
        <div className="flex flex-col gap-1 pt-1 empty:hidden">{children}</div>
      )}
    </div>
  )
}

/** The word on the right that acts: Undo, Select, Clear, Try again. */
export function DoneAction({
  children,
  onClick,
  label,
}: {
  children: ReactNode
  onClick: () => void
  /** A fuller spoken name, when the word alone is not enough. */
  label?: string
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="rounded-sm type-label text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/50"
    >
      {children}
    </button>
  )
}

/** The word on the right that only says: Proposed (purple), Saved (grey). */
export function DoneMark({
  tone,
  children,
}: {
  tone: "proposed" | "saved"
  children: ReactNode
}) {
  return (
    <span
      className={cn(
        "type-label whitespace-nowrap",
        tone === "proposed" ? "text-state-proposed" : "text-muted-foreground"
      )}
    >
      {children}
    </span>
  )
}
