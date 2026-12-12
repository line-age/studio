/*
 * The basemap is Mapbox's light style, whose state boundaries are dashed. On
 * the map a dash says what waits for a person (a proposed path or end), so the
 * boundaries are drawn solid and lighter instead (B12; plan 008, 4.6).
 */

/** The style's state and province boundary lines; their halo is left alone. */
const STATE_BOUNDARIES = ["admin-1-boundary"]

/** A dash pattern with no gap: a solid line. */
const SOLID = [1, 0]

/** How strong a state line is drawn, under the style's own. */
const BOUNDARY_OPACITY = 0.6

/** The little of the map this needs, so a test can stand in for it. */
interface StyledMap {
  getLayer(id: string): unknown
  setPaintProperty(layer: string, name: string, value: unknown): void
}

/** Draws the basemap's state boundaries solid and lighter, where it has them. */
export function solidStateBoundaries(map: StyledMap): void {
  for (const id of STATE_BOUNDARIES) {
    if (!map.getLayer(id)) continue
    map.setPaintProperty(id, "line-dasharray", SOLID)
    map.setPaintProperty(id, "line-opacity", BOUNDARY_OPACITY)
  }
}
