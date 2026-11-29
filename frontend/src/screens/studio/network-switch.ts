import { createContext, use } from "react"

import type { Network } from "@/data/schema"

/** Which network is on screen, which can be, and the way to another. */
export interface NetworkSwitch {
  /** The network on screen, by store's key. */
  current: string
  /** Every network that has sections. Empty: only the one on screen. */
  offered: readonly string[]
  /**
   * Show another network. `shown` is the one on screen as it is now: on the
   * sample its edits are kept for when the person comes back.
   */
  switchTo: (key: string, shown?: Network) => void
}

export const NetworkSwitchContext = createContext<NetworkSwitch | null>(null)

/** The switch between networks; null where a part is shown on its own. */
export function useNetworkSwitch(): NetworkSwitch | null {
  return use(NetworkSwitchContext)
}
