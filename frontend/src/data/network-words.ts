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

export interface NetworkWords {
  key: string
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
  /** What a section of it is called when no source names it: "gas". */
  kind: string
  /** What one is, as Help's Words list starts its meaning. */
  whole: string
  /** The fact that says how big a section is; null when the network has none. */
  size: SizeFact | null
}

/** A network's size fact: a pipe's diameter, a line's voltage. */
export interface SizeFact {
  /** Its row, as a section's claim is named: "Diameter". */
  attribute: string
  /** Store's key for it: "diameter". */
  key: string
  /** Inside a sentence: "diameter", "diameters". */
  word: string
  words: string
  /** The unit its values end with ("31 in"), and the unit in words. */
  unit: string
  units: string
  /** A number a person might type for one. */
  example: string
}

export const GAS_WORDS: NetworkWords = {
  key: "gas",
  name: "Natural gas",
  line: "pipeline",
  lines: "pipelines",
  Line: "Pipeline",
  Lines: "Pipelines",
  kind: "gas",
  whole: "One named system of pipe as a whole",
  size: {
    attribute: "Diameter",
    key: "diameter",
    word: "diameter",
    words: "diameters",
    unit: "in",
    units: "inches",
    example: "31",
  },
}

export const ELECTRIC_WORDS: NetworkWords = {
  key: "electric",
  name: "Electricity",
  line: "line",
  lines: "lines",
  Line: "Line",
  Lines: "Lines",
  kind: "electricity",
  whole: "One named power line as a whole",
  size: {
    attribute: "Voltage",
    key: "voltage",
    word: "voltage",
    words: "voltages",
    unit: "kV",
    units: "kilovolts",
    example: "132",
  },
}

type NetworkKey = (typeof NETWORK_KEYS)[number]

/**
 * The words of each of store's networks; null where Studio has none yet, so
 * the network goes by its key (below). A key added to NETWORK_KEYS fails the
 * type check here until it says which.
 */
const KNOWN_WORDS: Record<NetworkKey, NetworkWords | null> = {
  gas: GAS_WORDS,
  electric: ELECTRIC_WORDS,
  oil: null,
  refined: null,
  road: null,
  water: null,
}
/** Words in use: the known ones, then each other network the first time it is asked for. */
const WORDS: Partial<Record<string, NetworkWords>> = {}
for (const [key, words] of Object.entries(KNOWN_WORDS))
  if (words) WORDS[key] = words

/**
 * Which of store's networks this is. One that does not say is natural gas
 * (every sample and answer before networks were told apart).
 */
export function networkKey(network: { network?: string }): string {
  return network.network ?? "gas"
}

/**
 * The words of a network. One that does not say which it is, is natural gas
 * (every sample and answer before networks were told apart). One Studio has
 * no words for yet still opens: it goes by its key, its lines are lines, and
 * it has no size fact.
 */
export function wordsOf(network: { network?: string }): NetworkWords {
  const key = networkKey(network)
  // Kept, so a network's words are one object however often they are asked for.
  return (WORDS[key] ??= {
    ...ELECTRIC_WORDS,
    key,
    name: key.charAt(0).toLocaleUpperCase() + key.slice(1),
    kind: key,
    whole: "One named line as a whole",
    size: null,
  })
}

/** Every network's size fact, for naming a row whatever network is on screen. */
export const SIZE_FACTS: readonly SizeFact[] = [
  GAS_WORDS,
  ELECTRIC_WORDS,
].flatMap((words) => words.size ?? [])
