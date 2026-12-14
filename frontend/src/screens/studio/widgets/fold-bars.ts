import type { BlockOf } from "@/data/agent/widget-spec"

/** At most this many bars; the rest fold into "n others" (Figma `118:107`). */
const MOST_BARS = 7
/** Upright bars in a chat widened past `WIDE_PX` have room for this many. */
const MOST_BARS_WIDE = 10
/** The width, in CSS pixels, from which upright bars have room for more. */
const WIDE_PX = 448

/** How many bars fit across this width: seven, or ten in a wide chat. */
export const mostBars = (width: number) =>
  width >= WIDE_PX ? MOST_BARS_WIDE : MOST_BARS

export type Bar = {
  label: string
  value: number
  unknown: boolean
  /** The groups the bar stands for, by label: one, or every group folded into "n others". */
  keys: string[]
}

/**
 * The bars to draw: known groups in the order sent, past the most folded into
 * one "n others", and Unknown always its own bar, last. Never dropped, never
 * merged.
 */
export function foldBars(
  rows: BlockOf<"bars">["rows"],
  most = MOST_BARS
): Bar[] {
  const known: Bar[] = rows.flatMap((r) =>
    r.label === null
      ? []
      : [{ label: r.label, value: r.value, unknown: false, keys: [r.label] }]
  )
  const hasUnknown = rows.some((r) => r.label === null)
  const unknown = rows
    .filter((r) => r.label === null)
    .reduce((sum, r) => sum + r.value, 0)
  const room = most - (hasUnknown ? 1 : 0)
  const folded = known.slice(room - 1)
  const bars =
    known.length > room
      ? [
          ...known.slice(0, room - 1),
          {
            label: `${folded.length} others`,
            value: folded.reduce((sum, b) => sum + b.value, 0),
            unknown: false,
            keys: folded.map((b) => b.label),
          },
        ]
      : known
  return hasUnknown
    ? [
        ...bars,
        { label: "Unknown", value: unknown, unknown: true, keys: ["Unknown"] },
      ]
    : bars
}
