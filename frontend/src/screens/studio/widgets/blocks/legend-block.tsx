import { StatusWord } from "@/components/status-word"
import type { BlockOf } from "@/data/agent/widget-spec"
import { cn } from "@/lib/utils"

import { colourCss } from "../../chat-colours"

/**
 * What each colour on the map means (Figma `121:105`, "Colour by"): each row
 * a line in its colour, the group and how many sections. Unknown is the
 * orange word, its line dotted as the map draws a line with a fact Unknown;
 * it is always last. The Colour by widget and the map key both show it.
 */
export function LegendBlock({
  block,
  className,
}: {
  block: { items: readonly BlockOf<"legend">["items"][number][] }
  /** In place of the widget body's side padding, as the map key has it. */
  className?: string
}) {
  return (
    <ul
      className={cn(
        // Wide, two columns of colours side by side.
        "flex flex-col gap-2 px-2.5 @lg/widget:grid @lg/widget:grid-cols-2 @lg/widget:gap-x-5",
        className
      )}
    >
      {block.items.map((item) => {
        const unknown = item.colour === "unknown"
        return (
          <li key={item.label} className="flex items-center gap-2">
            <svg
              viewBox="0 0 20 16"
              aria-hidden="true"
              className="h-4 w-5 shrink-0"
              fill="none"
              strokeLinecap="round"
            >
              <path
                d="M2 8H18"
                stroke={colourCss(item.colour)}
                strokeWidth={3}
                strokeDasharray={unknown ? "0.1 5" : undefined}
              />
            </svg>
            {unknown ? (
              <span className="min-w-0 flex-1">
                <StatusWord kind="unknown">{item.label}</StatusWord>
              </span>
            ) : (
              <span className="min-w-0 flex-1 truncate type-label text-foreground">
                {item.label}
              </span>
            )}
            <span className="shrink-0 type-label text-muted-foreground tabular-nums">
              {item.count.toLocaleString("en-GB")}
            </span>
          </li>
        )
      })}
    </ul>
  )
}
