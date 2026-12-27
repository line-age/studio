import { Icon } from "@/components/icons/icon"
import { Switch } from "@/components/ui/switch"
import type { BlockOf, LineColour } from "@/data/agent/widget-spec"
import { cn } from "@/lib/utils"

import { COLOUR_NAMES, colourCss, SET_COLOURS } from "../../chat-colours"

/**
 * One set in a colour of its own (Figma `121:105`, "Colour a set"): the set
 * in its rule's words, the map's six line colours to pick from (the picked
 * one ringed; a colour the person named by word, as red, comes first) and
 * whether every other line is drawn faint, with what that does. Your view
 * only.
 */
export function SetColourBlock({
  block,
  onColour,
  onFade,
}: {
  block: Omit<BlockOf<"set-colour">, "kind">
  /** A colour chosen. */
  onColour?: (colour: LineColour) => void
  /** The faint switch turned. */
  onFade?: (fade: boolean) => void
}) {
  const colours: readonly LineColour[] = SET_COLOURS.includes(block.colour)
    ? SET_COLOURS
    : [block.colour, ...SET_COLOURS]
  return (
    <div className="flex flex-col gap-2 px-2.5">
      <p className="flex min-w-0 items-center gap-1.5 type-label">
        <span className="text-muted-foreground">Set</span>
        <span className="truncate rounded-sm bg-input px-1.5 py-0.5 text-foreground">
          {block.set}
        </span>
      </p>
      <div
        role="radiogroup"
        aria-label="Colour"
        className="flex flex-wrap items-center gap-x-2 gap-y-1"
      >
        <span className="type-label text-muted-foreground">Colour</span>
        {colours.map((colour) => {
          const picked = block.colour === colour
          return (
            <button
              key={colour}
              type="button"
              role="radio"
              aria-checked={picked}
              aria-label={COLOUR_NAMES[colour]}
              onClick={() => {
                if (!picked) onColour?.(colour)
              }}
              className={cn(
                "flex size-5.5 items-center justify-center rounded-full outline-none hover:bg-secondary-hover focus-visible:ring-2 focus-visible:ring-ring",
                picked && "ring-2 ring-primary"
              )}
            >
              <span
                className="size-4 rounded-full"
                style={{ backgroundColor: colourCss(colour) }}
              />
            </button>
          )
        })}
      </div>
      <label className="flex items-center gap-2 type-label text-foreground">
        <Icon name="eye-off" className="text-muted-foreground" />
        <span className="min-w-0 flex-1">Fade every other line</span>
        <Switch checked={block.fade} onCheckedChange={(on) => onFade?.(on)} />
      </label>
      {block.note ? (
        <p className="type-micro text-muted-foreground">{block.note}</p>
      ) : null}
    </div>
  )
}
