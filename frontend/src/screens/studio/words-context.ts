import { createContext, use } from "react"

import { GAS_WORDS, type NetworkWords } from "@/data/network-words"

/**
 * The words of the network on screen (src/data/network-words.ts). The data
 * provider sets it; a part shown on its own, as in a story, reads natural
 * gas's unless it is given another.
 */
export const WordsContext = createContext<NetworkWords>(GAS_WORDS)

/** The words of the network on screen. */
export function useWords(): NetworkWords {
  return use(WordsContext)
}
