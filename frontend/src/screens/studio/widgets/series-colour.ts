import type { SeriesColour } from "@/data/agent/widget-spec"

/**
 * A series' colour as Tailwind classes, written out so the build keeps them.
 * The chart colours are blues and slates; Unknown keeps its own orange and is
 * always said with its word.
 */
export const SERIES_BG: Record<SeriesColour, string> = {
  "chart-1": "bg-chart-1",
  "chart-2": "bg-chart-2",
  "chart-3": "bg-chart-3",
  "chart-4": "bg-chart-4",
  "chart-5": "bg-chart-5",
  unknown: "bg-state-unknown",
  muted: "bg-off-foreground",
}

export const SERIES_TEXT: Record<SeriesColour, string> = {
  "chart-1": "text-chart-1",
  "chart-2": "text-chart-2",
  "chart-3": "text-chart-3",
  "chart-4": "text-chart-4",
  "chart-5": "text-chart-5",
  unknown: "text-state-unknown",
  muted: "text-off-foreground",
}

/** The colour as a CSS value, for a chart library that takes one. */
export function seriesVar(colour: SeriesColour): string {
  if (colour === "unknown") return "var(--state-unknown)"
  if (colour === "muted") return "var(--off-foreground)"
  return `var(--${colour})`
}
