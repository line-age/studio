import { AppMark } from "@/components/app-mark"
import { Icon, type IconName } from "@/components/icons/icon"

/**
 * The Agent at work (Figma WorkingLine, `8:902`): the one place the app mark
 * is the Agent's icon, purple on a light tile, its lines lit in turn; the
 * words; "(esc to cancel)". Esc stops it where the Agent has focus. While a
 * tool runs, its icon sits after the mark (Figma `127:248`); thinking has
 * none, since no tool is chosen yet.
 */
export function WorkingLine({
  words,
  searching = false,
  onStop,
  stopLabel = "Stop",
  icon,
}: {
  /** What it is doing now: "Reading store", "Searching the web · source 3 of 5". */
  words: string
  /** A search: the mark traces its lines instead of lighting them. */
  searching?: boolean
  /** Stops it: "(esc to cancel)" is then also a button. */
  onStop?: () => void
  /** The stop button's spoken name. */
  stopLabel?: string
  /** The running tool's icon (`tool-words.ts`); none while thinking. */
  icon?: IconName
}) {
  return (
    <div role="status" className="flex w-full items-center gap-1.75">
      <span className="flex size-5 shrink-0 items-center justify-center rounded-md bg-agent-working-subtle text-agent-working">
        <AppMark
          state={searching ? "searching" : "thinking"}
          fit="icon"
          className="size-4"
        />
      </span>
      {icon ? (
        <Icon
          name={icon}
          className="text-agent-working"
          data-testid="tool-icon"
        />
      ) : null}
      <span className="min-w-0 flex-1 truncate type-body-strong text-primary">
        {words}
      </span>
      {onStop ? (
        <button
          type="button"
          aria-label={stopLabel}
          onClick={onStop}
          className="shrink-0 rounded-sm type-label text-off-foreground outline-none hover:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          (esc to cancel)
        </button>
      ) : (
        <span className="shrink-0 type-label text-off-foreground">
          (esc to cancel)
        </span>
      )}
    </div>
  )
}
