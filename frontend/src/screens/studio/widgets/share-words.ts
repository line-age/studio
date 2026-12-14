/**
 * A part's share of a whole, as a person reads it: a whole percent, but never
 * "0%" for a part that holds something nor "100%" for one that is not all of
 * it ("6 cited · 0%" read live, 2026-12-14). Under 1% and over 99% say so.
 */
export function shareWords(value: number, whole: number): string {
  if (whole <= 0 || value <= 0) return "0%"
  if (value >= whole) return "100%"
  const share = (value / whole) * 100
  if (share < 1) return "under 1%"
  if (share > 99) return "over 99%"
  return `${Math.round(share)}%`
}
