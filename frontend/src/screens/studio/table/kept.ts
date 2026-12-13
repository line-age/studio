/*
 * What the table keeps in this browser, not in the link: the drawer's
 * height and the columns' widths. Storage can be blocked or hold anything;
 * then the table goes back to its own sizes.
 */

/** A kept number, or null when none (or not a number). */
export function keptNumber(key: string): number | null {
  try {
    const value = Number(localStorage.getItem(key))
    return Number.isFinite(value) && value > 0 ? value : null
  } catch {
    return null
  }
}

/** Kept widths by column id; anything that is not one is dropped. */
export function keptSizes(key: string): Record<string, number> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? "{}")
    if (typeof parsed !== "object" || parsed === null) return {}
    return Object.fromEntries(
      Object.entries(parsed).filter(
        (entry): entry is [string, number] =>
          typeof entry[1] === "number" && entry[1] > 0
      )
    )
  } catch {
    return {}
  }
}

/** Keeps a value, or forgets it with null. */
export function keep(key: string, value: number | object | null) {
  try {
    if (value === null) localStorage.removeItem(key)
    else
      localStorage.setItem(
        key,
        typeof value === "number" ? String(value) : JSON.stringify(value)
      )
  } catch {
    // Storage can be blocked; the size then lasts for this visit only.
  }
}
