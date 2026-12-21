import { AppMark } from "@/components/app-mark"
import { Icon, type IconName } from "@/components/icons/icon"

/**
 * The Agent at work (Figma "Agent: working states", `127:248`): the one place
 * the app mark is the Agent's icon, its lines lit in turn; the words in the
 * Agent's purple; "esc to cancel". Esc stops it where the Agent has focus.
 * While a tool runs, its icon sits after the mark; thinking has none, since
 * no tool is chosen yet. Always the last thing in the thread.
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
    <div role="status" className="flex w-full items-center gap-1.5">
      <AppMark
        state={searching ? "searching" : "thinking"}
        fit="icon"
        className="size-4 shrink-0 text-agent-working"
      />
      {icon ? (
        <Icon
          name={icon}
          className="size-3.5 shrink-0 text-agent-working"
          data-testid="tool-icon"
        />
      ) : null}
      <span className="min-w-0 flex-1 truncate type-label-strong text-agent-working">
        {words}
      </span>
      {onStop ? (
        <button
          type="button"
          aria-label={stopLabel}
          onClick={onStop}
          className="shrink-0 rounded-sm type-micro text-off-foreground outline-none hover:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          esc to cancel
        </button>
      ) : (
        <span className="shrink-0 type-micro text-off-foreground">
          esc to cancel
        </span>
      )}
    </div>
  )
}
