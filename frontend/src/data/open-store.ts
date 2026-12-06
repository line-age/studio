import {
  loadNetwork,
  pickNetwork,
  storeNetwork,
  storeNetworks,
} from "./load-network"
import { NETWORK_KEYS } from "./network-words"
import type { Network } from "./schema"

/** What a screen opens on: the networks offered, and the one shown. */
export interface Opening {
  offered: Promise<string[]>
  network: Promise<Network>
}

/**
 * Opens store's data without waiting to hear which networks it holds. The
 * network asked for (else the usual one) is read at once; when it has
 * sections it is the one `pickNetwork` would choose, so it is shown. Only
 * when it has none, or cannot be read, are the offered networks waited for
 * and the choice made among them: another network is read, or the first
 * read's error stands. Which networks are offered is asked after
 * that first read, never beside it: those reads would compete with it for
 * store and for the browser's connections. `chosen` hears the key each time
 * one is settled on.
 */
export function openStore(
  asked: string | null,
  chosen: (key: string) => void
): Opening {
  const known: readonly string[] = NETWORK_KEYS
  const first = asked !== null && known.includes(asked) ? asked : storeNetwork()
  chosen(first)
  const read = loadNetwork(first)
  const offered = read.then(
    () => storeNetworks(),
    () => storeNetworks()
  )
  // A network with no section is not read: store's answer is refused as one
  // Studio cannot show. So a read that fails is also how "none here" is heard.
  const network = read.catch(async (error: unknown) => {
    const key = pickNetwork(asked, await offered)
    if (key === first) throw error
    chosen(key)
    return loadNetwork(key)
  })
  return { offered, network }
}
