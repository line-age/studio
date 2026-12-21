import type { BlockOf } from "@/data/agent/widget-spec"

/** The least room an edition's year needs on the axis, in CSS pixels. */
const LABEL_PX = 32
/** The chart's width as drawn in Figma, where nothing measured it yet. */
export const AREA_WIDTH = 320

/**
 * Where each point sits across, from 0 to 1: at its real year when every
 * point is a year, so uneven gaps between editions show; else evenly.
 */
export function across(points: BlockOf<"area">["points"]): number[] {
  const years = points.map((p) => Number(p.at))
  if (points.length < 2) return points.map(() => 0.5)
  if (years.every((y) => Number.isFinite(y))) {
    const first = years[0]
    const span = years[years.length - 1] - first || 1
    return years.map((y) => (y - first) / span)
  }
  return points.map((_, i) => i / (points.length - 1))
}

/**
 * The years the axis can say, at this width in pixels, without two running
 * into each other: the first,
 * then each one far enough from the last said; the last edition is always
 * said, in place of one too near it.
 */
export function labelled(
  xs: readonly number[],
  width = AREA_WIDTH
): Set<number> {
  // The same 32 px is a smaller share of a wider chart: more years fit.
  const LABEL_ROOM = LABEL_PX / Math.max(1, width)
  const said: number[] = []
  const lastSaid = () => xs[said[said.length - 1]]
  xs.forEach((x, i) => {
    if (said.length === 0 || x - lastSaid() >= LABEL_ROOM) said.push(i)
  })
  const end = xs.length - 1
  if (end > 0 && said[said.length - 1] !== end) {
    if (said.length > 1 && xs[end] - lastSaid() < LABEL_ROOM) said.pop()
    said.push(end)
  }
  return new Set(said)
}
