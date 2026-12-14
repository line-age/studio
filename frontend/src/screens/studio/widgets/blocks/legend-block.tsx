import type { BlockOf } from "@/data/agent/widget-spec"
import { cn } from "@/lib/utils"

import { SERIES_BG } from "../series-colour"

/**
 * What each colour on the map means (Figma `121:105`, "Colour by"): a line in
 * its colour, a name and a count per row. Unknown keeps its orange, dotted
 * as the map draws it.
 */
export function LegendBlock({ block }: { block: BlockOf<"legend"> }) {
  return (
    <ul className="flex flex-col gap-2 px-2.5">
      {block.items.map((item) => (
        <li key={item.label} className="flex items-center gap-2">
          <span aria-hidden className="flex w-5 shrink-0 items-center">
            {item.colour === "unknown" ? (
              <span className="h-0 w-4.5 border-t-2 border-dotted border-state-unknown" />
            ) : (
              <span
                className={cn(
                  "h-0.5 w-4.5 rounded-full",
                  SERIES_BG[item.colour]
                )}
              />
            )}
          </span>
          <span className="min-w-0 flex-1 truncate type-label text-foreground">
            {item.label}
          </span>
          <span className="shrink-0 type-label text-muted-foreground tabular-nums">
            {item.count.toLocaleString("en-GB")}
          </span>
        </li>
      ))}
    </ul>
  )
}
