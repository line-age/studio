import { Switch } from "@/components/ui/switch"
import type { BlockOf, SeriesColour } from "@/data/agent/widget-spec"
import { cn } from "@/lib/utils"

import { SERIES_BG } from "../series-colour"

const COLOURS: SeriesColour[] = [
  "chart-1",
  "chart-2",
  "chart-3",
  "chart-4",
  "chart-5",
]
const NAMES: Record<SeriesColour, string> = {
  "chart-1": "Blue",
  "chart-2": "Deep blue",
  "chart-3": "Slate",
  "chart-4": "Light blue",
  "chart-5": "Dark slate",
  unknown: "Orange",
  muted: "Grey",
}

/**
 * One set in a colour of its own (Figma `121:105`, "Colour a set"; not decided
 * by the owner): the set in its rule's words, a colour from the chart colours
 * and whether every other line is drawn faint. Your view only.
 */
export function SetColourBlock({
  block,
  onColour,
  onFade,
}: {
  block: BlockOf<"set-colour">
  /** A colour chosen. */
  onColour?: (colour: SeriesColour) => void
  /** The faint switch turned. */
  onFade?: (fade: boolean) => void
}) {
  return (
    <div className="flex flex-col gap-2 px-2.5">
      <p className="flex items-center gap-1.5 type-label">
        <span className="text-muted-foreground">Set</span>
        <span className="truncate rounded-sm bg-input px-1.5 py-0.5 text-foreground">
          {block.set}
        </span>
      </p>
      <div
        role="radiogroup"
        aria-label="Colour"
        className="flex items-center gap-2"
      >
        <span className="type-label text-muted-foreground">Colour</span>
        {COLOURS.map((colour) => (
          <button
            key={colour}
            type="button"
            role="radio"
            aria-checked={block.colour === colour}
            aria-label={NAMES[colour]}
            onClick={() => onColour?.(colour)}
            className={cn(
              "flex size-5.5 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
              block.colour === colour && "ring-2 ring-border"
            )}
          >
            <span className={cn("size-3.5 rounded-full", SERIES_BG[colour])} />
          </button>
        ))}
      </div>
      <label className="flex items-center gap-2 type-label text-foreground">
        <span className="flex-1">Fade every other line</span>
        <Switch checked={block.fade} onCheckedChange={(on) => onFade?.(on)} />
      </label>
      {block.note ? (
        <p className="type-micro text-muted-foreground">{block.note}</p>
      ) : null}
    </div>
  )
}
