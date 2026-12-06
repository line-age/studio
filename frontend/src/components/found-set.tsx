import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

/** A way on under a found set: a stock button. */
export interface FoundSetAction {
  /** What the press does: "Select these 6", "Show them", "Undo". */
  label: string
  onPress: () => void
  /** The pointer or the focus is on it, or left it: for a preview on the map. */
  onPoint?: (on: boolean) => void
}

/**
 * What the Agent did to the view, or offers to do, for any rule: one line
 * (what happened, the rule in words, the count), an optional second line and
 * up to three buttons. Nothing is written, so it is a plain line and not a
 * card. Figma: FoundSet, `627:26727` (section 33).
 */
export function FoundSet({
  line,
  note,
  actions = [],
  state = "current",
}: {
  /** "Selected 143 sections: in New York and in no pipeline." */
  line?: string
  /** What else to know: "12 more are hidden by the switch and your filters." */
  note?: string
  /** At most three; shown only while `state` is current. */
  actions?: readonly FoundSetAction[]
  /**
   * current: its buttons work. past: a later change took its place, the line
   * stays. undone: the person put the view back.
   */
  state?: "current" | "past" | "undone"
}) {
  const shown = state === "current" ? actions.slice(0, 3) : []
  return (
    <div className="flex flex-col gap-0.5 break-words" data-state={state}>
      {line && (
        <p
          className={cn(
            "type-ui-sm",
            state !== "current" && "text-muted-foreground"
          )}
        >
          {line}
          {state === "undone" && " Undone."}
        </p>
      )}
      {note && state === "current" && (
        <p className="type-ui-xs text-muted-foreground">{note}</p>
      )}
      {shown.length > 0 && (
        <div className="flex flex-wrap gap-1 pt-1.5">
          {shown.map((action) => (
            <Button
              key={action.label}
              size="sm"
              variant="outline"
              onClick={action.onPress}
              onPointerEnter={() => action.onPoint?.(true)}
              onPointerLeave={() => action.onPoint?.(false)}
              onFocus={() => action.onPoint?.(true)}
              onBlur={() => action.onPoint?.(false)}
            >
              {action.label}
            </Button>
          ))}
        </div>
      )}
    </div>
  )
}
