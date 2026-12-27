import { DoneAction, DoneLine } from "@/components/done-line"

/** A next step under a found set: the word that acts. */
export interface FoundSetAction {
  /** What the press does: "Select these 6", "Show them", "Undo". */
  label: string
  onPress: () => void
  /** The pointer or the focus is on it, or left it: for a preview on the map. */
  onPoint?: (on: boolean) => void
}

/**
 * What the Agent did to the view, or offers to do, drawn as a done line
 * (redesign Figma DoneLine, `8:861`; Agent actions boards 6 to 9): the
 * branch, one grey sentence, the first action as the word on the right.
 * Any further action (Show them, Filter to these) sits under the line, as
 * quiet words. Undone ends "Undone." and has nothing to press.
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
  // Undo, Select or Clear is the word on the right; the rest go under.
  const [first, ...rest] = shown
  const action = (a: FoundSetAction) => (
    <span
      onPointerEnter={() => a.onPoint?.(true)}
      onPointerLeave={() => a.onPoint?.(false)}
      onFocus={() => a.onPoint?.(true)}
      onBlur={() => a.onPoint?.(false)}
    >
      <DoneAction onClick={a.onPress}>{a.label}</DoneAction>
    </span>
  )
  // No line of its own: the answer above says it, so the words that act stand
  // where the line would, and nothing is left once there is none to press.
  if (!line && state !== "undone")
    return shown.length > 0 ? (
      <div data-state={state}>
        <DoneLine
          sentence={
            <span className="flex flex-wrap gap-x-3 gap-y-1">
              {shown.map((a) => (
                <span key={a.label}>{action(a)}</span>
              ))}
            </span>
          }
        >
          {note && (
            <p className="pl-6 type-meta text-muted-foreground">{note}</p>
          )}
        </DoneLine>
      </div>
    ) : null
  return (
    <div data-state={state}>
      <DoneLine
        sentence={
          <>
            {line}
            {state === "undone" && " Undone."}
          </>
        }
        word={first ? action(first) : undefined}
      >
        {note && state === "current" && (
          <p className="pl-6 type-meta text-muted-foreground">{note}</p>
        )}
        {rest.length > 0 && (
          <div className="flex flex-wrap gap-x-3 gap-y-1 pl-6">
            {rest.map((a) => (
              <span key={a.label}>{action(a)}</span>
            ))}
          </div>
        )}
      </DoneLine>
    </div>
  )
}
