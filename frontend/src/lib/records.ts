/*
 * Typed keys and records. TypeScript types Object.keys as string[] and
 * Object.fromEntries as a record of string on purpose: an object may hold
 * more keys than its type says. Studio's records are built here from closed
 * lists or read back from objects Studio itself made, so their keys are the
 * type's; the two casts that say so live here, once.
 */

/** The keys of an object Studio built, typed as its own. */
export function keysOf<T extends object>(value: T): (keyof T)[] {
  // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- see the note above
  return Object.keys(value) as (keyof T)[]
}

/** A record with one entry per key of a closed list. */
export function recordOf<K extends string, V>(
  keys: readonly K[],
  value: (key: K) => V
): Record<K, V> {
  // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- see the note above
  return Object.fromEntries(keys.map((key) => [key, value(key)])) as Record<
    K,
    V
  >
}
