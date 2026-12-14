import { Icon } from "@/components/icons/icon"
import { Switch } from "@/components/ui/switch"

import type { LegendRow } from "../chat-colours"
import { LegendBlock } from "./blocks/legend-block"
import { Widget, type WidgetState } from "./widget"

/** A fact the map can be coloured by, as its tab reads. */
export interface ColourFact {
  key: string
  label: string
}

/**
 * The map coloured by a fact, as a live control in the chat (Figma `121:116`):
 * a tab per fact (switching re-colours the map at once, no model), what each
 * colour means, and whether each line carries its size. Your view only: Undo
 * puts back the map before the answer, Reset the plain map.
 */
export function ColourByWidget({
  facts,
  chosen,
  rows,
  labels,
  state = "ready",
  arrive = false,
  onFact,
  onLabels,
  onUndo,
  onReset,
}: {
  /** The tabs: two or three facts. */
  facts: readonly ColourFact[]
  /** The fact the map is coloured by now, by its key. */
  chosen: string
  /** What each colour means, Unknown last. */
  rows: readonly LegendRow[]
  /**
   * The size labels' switch: its words ("Label each line with its
   * diameter") and whether it is on. None on a network with no size fact.
   */
  labels?: { words: string; on: boolean } | null
  state?: WidgetState
  /** Shown for the first time in this visit. */
  arrive?: boolean
  /** Another tab chosen, by its key. */
  onFact?: (key: string) => void
  /** The size labels turned on or off. */
  onLabels?: (on: boolean) => void
  onUndo?: () => void
  onReset?: () => void
}) {
  const label = (key: string) => facts.find((f) => f.key === key)?.label ?? key
  return (
    <Widget
      spec={{
        tool: "style",
        title: "Colour by",
        meta: {
          kind: "switch",
          options: facts.map((f) => f.label),
          chosen: label(chosen),
        },
        source: "Your view only · the map key shows the same",
        undo: true,
        actions: [{ id: "reset", label: "Reset" }],
      }}
      state={state}
      arrive={arrive}
      onMeta={(option) => {
        const fact = facts.find((f) => f.label === option)
        if (fact) onFact?.(fact.key)
      }}
      onUndo={onUndo}
      onAction={(id) => {
        if (id === "reset") onReset?.()
      }}
    >
      <div
        role="group"
        aria-label="What the colours mean"
        className="flex flex-col gap-2"
      >
        <LegendBlock block={{ items: rows }} />
        {labels ? (
          <div className="flex flex-col gap-2 px-2.5">
            <hr className="border-border-subtle" />
            <label className="flex items-center gap-2 type-label text-foreground">
              <Icon name="label" className="text-muted-foreground" />
              <span className="min-w-0 flex-1">{labels.words}</span>
              <Switch
                checked={labels.on}
                onCheckedChange={(on) => onLabels?.(on)}
              />
            </label>
          </div>
        ) : null}
      </div>
    </Widget>
  )
}
