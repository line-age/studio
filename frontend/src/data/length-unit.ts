import { formatCount } from "./derive"

/*
 * The unit a length is said in. Studio measures every length in km (a
 * route as traced, the Length filter, a link's `len`); a person reads and
 * types it in the unit they chose, miles unless they say otherwise. Only
 * the words change: nothing kept or sent is in miles.
 */

export const LENGTH_UNITS = ["mi", "km"] as const
export type LengthUnit = (typeof LENGTH_UNITS)[number]

/** The unit Studio opens in: US units for now (the owner, 2026-12-21). */
const DEFAULT_LENGTH_UNIT: LengthUnit = "mi"

/** Each unit as a choice names it. */
export const LENGTH_UNIT_NAME: Record<LengthUnit, string> = {
  mi: "Miles",
  km: "Kilometres",
}

/** How many km one of the unit is. */
export const KM_PER: Record<LengthUnit, number> = { mi: 1.609344, km: 1 }

/** A length in km, in the unit. */
export const fromKm = (km: number, unit: LengthUnit): number =>
  km / KM_PER[unit]

/** "8.4 mi" under ten, "112 mi" from there: a traced line is no surveyed one. */
export function formatLength(km: number, unit: LengthUnit = "km"): string {
  const length = fromKm(km, unit)
  return length < 10
    ? `${length.toFixed(1)} ${unit}`
    : `${formatCount(Math.round(length))} ${unit}`
}

/** "112 mi": a length to the whole unit, for a sum or a table cell. */
export const wholeLength = (km: number, unit: LengthUnit): string =>
  `${formatCount(Math.round(fromKm(km, unit)))} ${unit}`

/**
 * A length kept in km as the unit's words say it in a sentence: to three
 * places, so 100 mi typed reads 100 again.
 */
export const kmAsTyped = (km: number, unit: LengthUnit): number =>
  unit === "km" ? km : Math.round(fromKm(km, unit) * 1000) / 1000

export const LENGTH_UNIT_KEY = "studio.length-unit"

/** The unit this browser last chose; miles when it chose none. */
export function readLengthUnit(): LengthUnit {
  try {
    const kept = localStorage.getItem(LENGTH_UNIT_KEY)
    return LENGTH_UNITS.find((unit) => unit === kept) ?? DEFAULT_LENGTH_UNIT
  } catch {
    return DEFAULT_LENGTH_UNIT
  }
}

/** Keeps the unit in this browser. */
export function keepLengthUnit(unit: LengthUnit) {
  try {
    localStorage.setItem(LENGTH_UNIT_KEY, unit)
  } catch {
    return
  }
}
