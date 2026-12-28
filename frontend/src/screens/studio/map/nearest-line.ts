import type { MapMouseEvent } from "react-map-gl/mapbox"

import { screenPaths, type Point, type ScreenLine } from "./lasso"

interface LineUnderPointer extends ScreenLine {
  faint: boolean
}

const SAME_PLACE = 2

function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const length = dx * dx + dy * dy
  const along =
    length === 0
      ? 0
      : Math.max(
          0,
          Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / length)
        )
  return Math.hypot(p[0] - a[0] - along * dx, p[1] - a[1] - along * dy)
}

const distanceToLine = (p: Point, line: ScreenLine) =>
  Math.min(
    ...line.paths.flatMap((path) =>
      path.slice(1).map((end, i) => distanceToSegment(p, path[i], end))
    )
  )

export function nearestLine(
  pointer: Point,
  lines: readonly LineUnderPointer[]
): string | null {
  const measured = lines.map((line) => ({
    line,
    distance: distanceToLine(pointer, line),
  }))
  const nearest = Math.min(...measured.map((m) => m.distance))
  const here = measured.filter((m) => m.distance <= nearest + SAME_PLACE)
  const picked = here.find((m) => !m.line.faint) ?? here.at(0)
  return picked?.line.id ?? null
}

/** The section a click or the pointer is on; null over none. */
export function sectionUnder(event: MapMouseEvent): string | null {
  const found = (event.features ?? []).flatMap(({ geometry, properties }) =>
    properties?.id ? [{ geometry, id: String(properties.id), properties }] : []
  )
  if (new Set(found.map((f) => f.id)).size < 2) return found.at(0)?.id ?? null
  return nearestLine(
    [event.point.x, event.point.y],
    found.flatMap(({ geometry, id, properties }) =>
      geometry.type === "LineString" || geometry.type === "MultiLineString"
        ? [
            {
              id,
              faint: properties.faint === true,
              paths: screenPaths(geometry, (at) => event.target.project(at)),
            },
          ]
        : []
    )
  )
}
