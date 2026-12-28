import { useState } from "react"
import type { MapMouseEvent } from "react-map-gl/mapbox"

import {
  addPoint,
  endMeasure,
  startMeasure,
  type LngLat,
  type Measure,
} from "./measure"

/**
 * Measuring: the tile starts it, each click adds a point, a double click or
 * Enter ends the line, and the tile again or Esc clears it.
 */
export function useMeasure() {
  /** The line measured, running or ended; null when there is none. */
  const [line, setLine] = useState<Measure | null>(null)
  /** Where the pointer is, for the line to run on to. */
  const [pointer, setPointer] = useState<LngLat | null>(null)
  const running = line !== null && !line.done

  const toggle = () => {
    setPointer(null)
    setLine(line ? null : startMeasure())
  }

  /** Adds the place clicked; false when no measurement is running. */
  const click = (event: MapMouseEvent) => {
    if (!running) return false
    setLine(addPoint(line, [event.lngLat.lng, event.lngLat.lat]))
    return true
  }

  const follow = (event: MapMouseEvent) => {
    if (running) setPointer([event.lngLat.lng, event.lngLat.lat])
  }

  /** Ends the line and leaves it drawn; false when none is running. */
  const end = () => {
    if (!running) return false
    setLine(endMeasure(line))
    return true
  }

  /** Clears the line, running or ended; false when there is none. */
  const clear = () => {
    if (!line) return false
    setLine(null)
    return true
  }

  return { line, pointer, running, toggle, click, follow, end, clear }
}
