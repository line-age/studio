/*
 * Typed keys. TypeScript types Object.keys as string[] on purpose: an object
 * may hold more keys than its type says. Studio reads keys back here from
 * objects Studio itself made, so they are the type's; the cast that says so
 * lives here, once.
 */

/** The keys of an object Studio built, typed as its own. */
export function keysOf<T extends object>(value: T): (keyof T)[] {
  // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- see the note above
  return Object.keys(value) as (keyof T)[]
}
