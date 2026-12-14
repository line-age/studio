import { Icon, type IconName } from "@/components/icons/icon"
import { StatusWord } from "@/components/status-word"
import type { BlockOf } from "@/data/agent/widget-spec"
import { dayAndTime } from "@/data/history"

type Entry = BlockOf<"timeline">["entries"][number]

/** When it was made in the reader's own day and time; the Agent's words where it sent no time. */
function whenOf(entry: Entry, now: Date): string {
  const at = entry.at ? new Date(entry.at) : null
  return at && !Number.isNaN(at.getTime()) ? dayAndTime(at, now) : entry.when
}

const MARK: Record<Entry["did"], IconName> = {
  accepted: "check",
  proposed: "ask",
  rejected: "close",
  set: "pencil",
  replaced: "undo",
}

/**
 * Who changed a fact, newest first (Figma `128:429`): who and what they did,
 * the value and its sources, when; then what holds now. From the claims: a
 * proposal and a rejection are kept, so the history is whole.
 */
export function TimelineBlock({
  block,
  now = new Date(),
}: {
  /** What the tool sent. */ block: BlockOf<"timeline">
  /** The reader's clock, for "Today" and "Yesterday"; fixed in a story. */ now?: Date
}) {
  return (
    <div className="flex flex-col gap-2 px-2.5">
      <ol className="flex flex-col gap-2">
        {block.entries.map((entry, i) => (
          <li key={`${entry.when}-${i}`} className="flex items-start gap-2">
            <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-band text-muted-foreground">
              <Icon name={MARK[entry.did]} className="size-3" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="type-label">
                <span className="type-label-strong text-strong-foreground">
                  {entry.who}
                </span>{" "}
                <span className="text-muted-foreground">{entry.did}</span>
              </span>
              <span className="type-label text-foreground">{entry.what}</span>
            </span>
            <span className="shrink-0 type-micro text-muted-foreground">
              {whenOf(entry, now)}
            </span>
          </li>
        ))}
      </ol>
      {block.holds ? (
        <p className="flex items-center gap-1.5 rounded-md bg-band px-2 py-1.5 type-label">
          <span className="text-muted-foreground">Holds now</span>
          {block.holds.value === null ? (
            <StatusWord kind="unknown" className="type-label-strong" />
          ) : (
            <span className="min-w-0 truncate type-label-strong text-strong-foreground">
              {block.holds.value}
            </span>
          )}
          <span className="flex-1" />
          {block.holds.value !== null ? (
            <StatusWord kind={block.holds.cited ? "cited" : "proposed"} />
          ) : null}
        </p>
      ) : null}
    </div>
  )
}
