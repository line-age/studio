import type { LineColour } from "@/data/agent/widget-spec"

import { SetColourBlock } from "./blocks/set-colour-block"
import { Widget, type WidgetState } from "./widget"

/** What fading does on the map, said under its switch. */
const FADE_NOTE = {
  on: "The rest of the network is drawn faint, in grey.",
  off: "The rest of the network keeps its colours.",
}

/**
 * One set in a colour of its own, as a live control in the chat (Figma
 * `121:185`): the shell with the set's block, whose colour and fading change
 * the map at once. Your view only: Undo puts back the map before the answer,
 * Select selects the set.
 */
export function ColourSetWidget({
  count,
  set,
  colour,
  fade,
  note,
  state = "ready",
  arrive = false,
  onColour,
  onFade,
  onUndo,
  onSelect,
}: {
  /** How many sections the set holds. */
  count: number
  /** The set in words: "North line", "the selection". */
  set: string
  /** The colour it is drawn in now. */
  colour: LineColour
  /** Every other line drawn faint. */
  fade: boolean
  /** Why the colour drawn is not the one named, when it is not. */
  note?: string
  state?: WidgetState
  /** Shown for the first time in this visit. */
  arrive?: boolean
  /** Another colour picked. */
  onColour?: (colour: LineColour) => void
  /** Fading turned on or off. */
  onFade?: (fade: boolean) => void
  onUndo?: () => void
  /** Select the set's sections. */
  onSelect?: () => void
}) {
  const fading = fade ? FADE_NOTE.on : FADE_NOTE.off
  const n = count.toLocaleString("en-GB")
  return (
    <Widget
      spec={{
        tool: "style",
        title: "Colour a set",
        meta: { kind: "count", text: `${n} section${count === 1 ? "" : "s"}` },
        source: "Your view only",
        undo: true,
        actions: [{ id: "select", label: `Select ${n}` }],
      }}
      state={state}
      arrive={arrive}
      onUndo={onUndo}
      onAction={(id) => {
        if (id === "select") onSelect?.()
      }}
    >
      <SetColourBlock
        block={{
          set: set.charAt(0).toLocaleUpperCase() + set.slice(1),
          colour,
          fade,
          note: note ? `${note} ${fading}` : fading,
        }}
        onColour={onColour}
        onFade={onFade}
      />
    </Widget>
  )
}
