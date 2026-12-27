/** "2026-11-12" as a local date. Days only: no time, no zone. */
const toDate = (iso: string) => {
  const [year, month, day] = iso.split("-").map(Number)
  return new Date(year, month - 1, day)
}

const dayFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
})

/** How a range reads in words; null when neither end is set. */
export function formatDateRange(
  from: string | null,
  to: string | null
): string | null {
  if (from && to) {
    return from === to
      ? dayFormat.format(toDate(from))
      : `${dayFormat.format(toDate(from))} to ${dayFormat.format(toDate(to))}`
  }
  if (from) return `From ${dayFormat.format(toDate(from))}`
  if (to) return `Until ${dayFormat.format(toDate(to))}`
  return null
}
