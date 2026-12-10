/**
 * The end of a switch over a closed set of kinds: a kind the switch does not
 * handle fails the type check here, so adding one names every place to change.
 */
export function assertNever(value: never): never {
  throw new Error(`Not handled: ${String(value)}`)
}
