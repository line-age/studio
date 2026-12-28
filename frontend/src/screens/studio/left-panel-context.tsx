import { createContext, use } from "react"

/*
 * The side regions of the screen, each opened and closed on its own: the
 * Agent at the far left, the list, and the right panel (Details). The map
 * and the table are the centre and always there. It is React state (not the
 * store) so a change can run inside a transition and animate.
 */
export type Region = "agent" | "list" | "right"

export interface RegionActions {
  /** Opens a region and brings it in front. */
  show: (region: Region) => void
  /** Closes a region that shows; opens one that does not, in front. */
  toggle: (region: Region) => void
  /** Opens and closes each region as given: the tour puts back what it moved. */
  restore: (open: Readonly<Record<Region, boolean>>) => void
  /**
   * The list changed the selection and stays in front: a tick, Space or a
   * range in the list builds a selection; it does not swap regions.
   */
  keep: () => void
}

export interface RegionsValue extends RegionActions {
  /** What the person left open. On a narrow screen not all of it shows. */
  open: Readonly<Record<Region, boolean>>
  /**
   * What shows now. On a narrow screen only one side region shows: the one
   * asked for last, or the right panel after a new selection. Use it, not
   * `open`, to know if the person can see a region.
   */
  shown: Readonly<Record<Region, boolean>>
}

export const RegionsContext = createContext<RegionsValue | null>(null)

export const RegionActionsContext = createContext<RegionActions | null>(null)

export function useRegions(): RegionsValue {
  const value = use(RegionsContext)
  if (!value)
    throw new Error("useRegions must be used inside the Studio screen")
  return value
}

export function useOptionalRegionActions(): RegionActions | null {
  return use(RegionActionsContext) ?? use(RegionsContext)
}

export function useRegionActions(): RegionActions {
  const value = useOptionalRegionActions()
  if (!value)
    throw new Error("useRegionActions must be used inside the Studio screen")
  return value
}
