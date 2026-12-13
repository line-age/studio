import { Icon } from "@/components/icons/icon"
import { StatusWord } from "@/components/status-word"

/**
 * One claim on one line (Figma ClaimLine, `8:478`): its value, its state
 * word in its colour, the period it holds for and how many sources cite
 * it. A click folds its citations in or out.
 */
export function ClaimLine({
  value,
  state,
  period,
  sources,
  open,
  onToggle,
}: {
  value: string
  state: "cited" | "proposed" | "by hand"
  /** "by 1947", "from 1953"; none when the source gives no period. */
  period?: string
  /** "7 sources", "Entered by hand". */
  sources: string
  open: boolean
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      aria-expanded={open}
      onClick={onToggle}
      className="flex w-full items-center gap-1.5 rounded-sm text-left outline-none hover:bg-hover focus-visible:ring-2 focus-visible:ring-ring/50"
    >
      <Icon
        name={open ? "chevron-down" : "chevron-right"}
        className="size-3 text-strong-foreground"
      />
      <span className="min-w-0 type-label break-words text-strong-foreground">
        {value}
      </span>
      {state === "by hand" ? (
        <span className="shrink-0 type-micro text-muted-foreground">
          By hand
        </span>
      ) : (
        <StatusWord kind={state} />
      )}
      {period && (
        <span className="shrink-0 type-micro text-muted-foreground">
          {period}
        </span>
      )}
      <span className="flex-1" />
      <span className="shrink-0 type-micro text-muted-foreground">
        {sources}
      </span>
    </button>
  )
}
