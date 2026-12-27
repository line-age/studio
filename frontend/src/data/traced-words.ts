import type { Geometry } from "./schema"

/** How a traced line reads as a value: its points, the parts of a line in several together. */
export function tracedWords(geometry: Geometry): string {
  const points =
    geometry.type === "LineString"
      ? geometry.coordinates.length
      : geometry.coordinates.flat().length
  return `${points} points, traced`
}
