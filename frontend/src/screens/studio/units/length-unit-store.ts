import { create } from "zustand"

import {
  keepLengthUnit,
  readLengthUnit,
  type LengthUnit,
} from "@/data/length-unit"

interface UnitsState {
  /** The unit every length on the screen is said in. */
  lengthUnit: LengthUnit
  /** Choose the unit; this browser keeps it. */
  setLengthUnit: (unit: LengthUnit) => void
}

/**
 * The units a person reads Studio in, kept in this browser and never in a
 * link: a length is in km in the address whoever opens it.
 */
export const useUnits = create<UnitsState>((set) => ({
  lengthUnit: readLengthUnit(),
  setLengthUnit: (lengthUnit) => {
    keepLengthUnit(lengthUnit)
    set({ lengthUnit })
  },
}))

/** The unit lengths are said in. */
export const useLengthUnit = (): LengthUnit => useUnits((s) => s.lengthUnit)
