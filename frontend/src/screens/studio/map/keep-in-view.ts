import type { Point } from "./lasso"

const EDGE = 72

export function keepInView(
  now: Point,
  clicked: Point,
  box: { width: number; height: number }
): Point {
  const x = Math.min(clicked[0], Math.max(box.width - EDGE, EDGE))
  const y = Math.min(clicked[1], Math.max(box.height - EDGE, EDGE))
  return [now[0] - x, now[1] - y]
}
