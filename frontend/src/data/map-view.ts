import type { Bounds } from "./derive"
import { fromKm, type LengthUnit } from "./length-unit"
import type { Looking } from "./question"

/*
 * Where the map is, as it goes with a question (plan 2026-12-14-003, C12;
 * Figma `122:291`): its width in km and a place to call it by. Pure.
 */

const EARTH_KM = 6371

/** How wide the map shows, in km, across its middle: rounded, at least 1. */
export function acrossKm([west, south, east, north]: Bounds): number {
  const lat = (((south + north) / 2) * Math.PI) / 180
  const dLon = ((east - west) * Math.PI) / 180
  // Along the parallel through the middle: a great circle is near it at map scales.
  return Math.max(1, Math.round(EARTH_KM * Math.cos(lat) * Math.abs(dLon)))
}

const TOWN_KM = 160
const STATE_KM = 1500

export function placeKind(bounds: Bounds): "place" | "region" | null {
  const across = acrossKm(bounds)
  if (across <= TOWN_KM) return "place"
  return across <= STATE_KM ? "region" : null
}

/**
 * The map view's pill and line: "Around Tulsa" close in, the state's name
 * further out, or with no place, the part shown.
 */
export function mapViewWords(
  place: string | null,
  bounds: Bounds,
  unit: LengthUnit = "km"
) {
  const across = Math.max(1, Math.round(fromKm(acrossKm(bounds), unit)))
  return {
    value: !place
      ? "This part of the map"
      : placeKind(bounds) === "region"
        ? place
        : `Around ${place}`,
    note: `about ${across} ${unit} across`,
  }
}

/**
 * The map view as it goes with a question: none while its pill is off or the
 * map has not been drawn.
 */
export function mapViewOf(
  view: Bounds | null,
  off: boolean,
  place: string | null
): Looking["map_view"] {
  if (!view || off) return undefined
  const bounds = onTheGlobe(view)
  return { place, across_km: acrossKm(bounds), bounds }
}

/**
 * The view as the Agent takes it, -180 to 180 and -90 to 90: a map panned onto
 * a copy of the world is moved back by whole turns, and what still lies past
 * the edge (zoomed out wider than the world, or across the date line) is cut.
 */
function onTheGlobe([west, south, east, north]: Bounds): Bounds {
  const [s, n] = [Math.max(-90, south), Math.min(90, north)]
  if (east - west >= 360) return [-180, s, 180, n]
  const turns = Math.floor((west + 180) / 360)
  return [west - turns * 360, s, Math.min(180, east - turns * 360), n]
}
