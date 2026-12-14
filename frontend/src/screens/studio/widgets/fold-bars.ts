import type { BlockOf } from "@/data/agent/widget-spec"

/** At most this many bars; the rest fold into "n others" (Figma `118:107`). */
export const MOST_BARS = 7

export type Bar = { label: string; value: number; unknown: boolean }

/**
 * The bars to draw: known groups in the order sent, past the most folded into
 * one "n others", and Unknown always its own bar, last. Never dropped, never
 * merged.
 */
export function foldBars(rows: BlockOf<"bars">["rows"]): Bar[] {
  const known: Bar[] = rows.flatMap((r) =>
    r.label === null ? [] : [{ label: r.label, value: r.value, unknown: false }]
  )
  const hasUnknown = rows.some((r) => r.label === null)
  const unknown = rows
    .filter((r) => r.label === null)
    .reduce((sum, r) => sum + r.value, 0)
  const room = MOST_BARS - (hasUnknown ? 1 : 0)
  const bars =
    known.length > room
      ? [
          ...known.slice(0, room - 1),
          {
            label: `${known.length - (room - 1)} others`,
            value: known.slice(room - 1).reduce((sum, b) => sum + b.value, 0),
            unknown: false,
          },
        ]
      : known
  return hasUnknown
    ? [...bars, { label: "Unknown", value: unknown, unknown: true }]
    : bars
}
