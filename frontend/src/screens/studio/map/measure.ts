import { pathKm } from "@/data/derive"
import { formatLength, type LengthUnit } from "@/data/length-unit"

/** A point on the map, longitude first. */
export type LngLat = [number, number]

/**
 * A measurement on the map: the points clicked, and whether it was ended
 * (double click or Enter). An ended one stays drawn until the Measure tile
 * is pressed again or Esc.
 */
export interface Measure {
  points: LngLat[]
  done: boolean
}

export const startMeasure = (): Measure => ({ points: [], done: false })

/** A click adds a point while the measurement is open. */
export const addPoint = (measure: Measure, point: LngLat): Measure =>
  measure.done ? measure : { ...measure, points: [...measure.points, point] }

/**
 * Ends the measurement. A double click has added its point twice (once per
 * click); the repeat is dropped.
 */
export function endMeasure(measure: Measure): Measure {
  const points = measure.points.filter(
    (p, i) =>
      i === 0 ||
      p[0] !== measure.points[i - 1][0] ||
      p[1] !== measure.points[i - 1][1]
  )
  return { points, done: true }
}

/**
 * The line drawn: the points clicked and, while it is open, on to the
 * pointer, so the distance runs as the pointer moves.
 */
export const measuredPath = (
  measure: Measure,
  pointer: LngLat | null
): LngLat[] =>
  !measure.done && pointer && measure.points.length > 0
    ? [...measure.points, pointer]
    : measure.points

/** What the measurement says: how far, or what to do first. */
export function measureWords(
  measure: Measure,
  pointer: LngLat | null,
  unit: LengthUnit = "km"
): string {
  const path = measuredPath(measure, pointer)
  if (path.length < 2) return "Click the map to start measuring"
  return formatLength(pathKm(path), unit)
}
