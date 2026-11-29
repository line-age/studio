/*
 * What differs between networks in what a person reads: the name of the
 * network, its word for a line as a whole, and the fact that says how big a
 * section is. The one place these are written; everything shown takes them
 * from here (a test, network-words.guard.test.ts, keeps it so).
 *
 * A sentence stays one sentence: it is written once, with the word put in
 * (`Move to a ${w.line}`), never once per network.
 */

/** Store's networks. */
export const NETWORK_KEYS = [
  "gas",
  "oil",
  "refined",
  "electric",
  "road",
  "water",
] as const

export type NetworkKey = (typeof NETWORK_KEYS)[number]

export interface NetworkWords {
  /** The network as the top bar names it: "Natural gas". */
  name: string
  /** A line as a whole, as written inside a sentence: "pipeline". */
  line: string
  /** Several of them: "pipelines". */
  lines: string
  /** At the start of a sentence or as a label: "Pipeline". */
  Line: string
  /** "Pipelines". */
  Lines: string
  /** What one is, as Help's Words list starts its meaning. */
  whole: string
}

export const GAS_WORDS: NetworkWords = {
  name: "Natural gas",
  line: "pipeline",
  lines: "pipelines",
  Line: "Pipeline",
  Lines: "Pipelines",
  whole: "One named system of pipe as a whole",
}

const WORDS: Partial<Record<string, NetworkWords>> = { gas: GAS_WORDS }

/** The words of a network; a network that says nothing is natural gas. */
export function wordsOf(network: { network?: string }): NetworkWords {
  return WORDS[network.network ?? "gas"] ?? GAS_WORDS
}
