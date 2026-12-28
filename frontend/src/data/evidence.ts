import type { Citation, CitationRole, ProposedEnd, Section } from "./schema"

/*
 * How evidence is put into words: what a source does for a claim, the dates a
 * source gives, and an end or cut a tool proposes. Pure functions.
 *
 * A date here is what a source says, never a build date: "by August 1929"
 * (the line was there by then), "between 1929 and 1931", never a bare year.
 */

export const LAST_SEEN_ATTRIBUTE = "Last seen"
const GEOMETRY_ATTRIBUTE = "Geometry"

export const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
]

export interface DateParts {
  year: number
  month?: number
  day?: number
}

/** "1929", "1929-08" or "1929-08-15"; anything else is not read. */
function parseDate(text: string): DateParts | null {
  const match = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/.exec(text.trim())
  if (!match) return null
  const year = Number(match[1])
  const month = match[2] === undefined ? undefined : Number(match[2])
  const day = match[3] === undefined ? undefined : Number(match[3])
  if (month !== undefined && (month < 1 || month > 12)) return null
  if (day !== undefined && (day < 1 || day > 31)) return null
  return { year, month, day }
}

/** "1929", "March 1929" or "15 March 1929", the words a date reads as. */
export function words({ year, month, day }: DateParts): string {
  if (month === undefined) return String(year)
  const named = `${MONTHS[month - 1]} ${year}`
  return day === undefined ? named : `${day} ${named}`
}

const MONTH_NAME = new RegExp(`(${MONTHS.join("|")})`)

/**
 * A claim value that embeds a date, read by a person rather than a form: the
 * words format exactly ("March 1929"), or failing that the first year found
 * ("1929 edition" reads as 1929). Anything in the text besides the date comes
 * back as `remainder`, trimmed of the stray punctuation left behind. `null`
 * when no date can be found at all.
 */
export function findEmbeddedDate(
  text: string
): { date: DateParts; remainder: string } | null {
  const exactDay = new RegExp(`^(\\d{1,2}) ${MONTH_NAME.source} (\\d{4})$`)
  const dayMatch = exactDay.exec(text.trim())
  if (dayMatch) {
    return {
      date: {
        day: Number(dayMatch[1]),
        month: MONTHS.indexOf(dayMatch[2]) + 1,
        year: Number(dayMatch[3]),
      },
      remainder: "",
    }
  }
  const exactMonth = new RegExp(`^${MONTH_NAME.source} (\\d{4})$`)
  const monthMatch = exactMonth.exec(text.trim())
  if (monthMatch) {
    return {
      date: {
        month: MONTHS.indexOf(monthMatch[1]) + 1,
        year: Number(monthMatch[2]),
      },
      remainder: "",
    }
  }
  const yearToken = /\b(1[89]\d{2}|20\d{2})\b/.exec(text)
  if (!yearToken) return null
  const remainder = text
    .slice(0, yearToken.index)
    .concat(text.slice(yearToken.index + yearToken[0].length))
    .replace(/^[\s,.-]+|[\s,.-]+$/g, "")
    .replace(/\s{2,}/g, " ")
  return { date: { year: Number(yearToken[0]) }, remainder }
}

/** The year a date falls in, or null when it has none Studio can read. */
export function yearOf(date: string | null | undefined): number | null {
  const year = date?.match(/\d{4}/)?.[0]
  return year ? Number(year) : null
}

/**
 * The period a claim holds for, in words: "by August 1929", "between August
 * 1929 and 1931", "from 1931", "in 1931". A form Studio cannot read is given
 * back as written rather than guessed at.
 */
export function formatValid(valid: string): string {
  const parts = valid.split("/")
  const open = (part: string) => part === "" || part === ".."
  if (parts.length === 1) {
    const date = parseDate(parts[0])
    if (!date) return valid
    return `${date.day === undefined ? "in" : "on"} ${words(date)}`
  }
  if (parts.length !== 2) return valid
  const [from, to] = parts
  const start = open(from) ? null : parseDate(from)
  const end = open(to) ? null : parseDate(to)
  if ((!open(from) && !start) || (!open(to) && !end)) return valid
  if (start && end) return `between ${words(start)} and ${words(end)}`
  if (end) return `by ${words(end)}`
  if (start) return `from ${words(start)}`
  return valid
}

/** A day as a card says it: "25 Nov 2026". */
export function shortDay(day: string): string {
  const date = parseDate(day)
  if (!date || date.day === undefined || date.month === undefined) return day
  return `${date.day} ${MONTHS[date.month - 1].slice(0, 3)} ${date.year}`
}

export const finderName = (foundBy: string) =>
  /^cite(@|$)/.test(foundBy) ? "the Agent" : foundBy

/** Who found a claim and when, as a line says it: "the Agent, 3 Dec 2026". */
export function foundWords(foundBy: string, madeAt?: string | null): string {
  const who = finderName(foundBy)
  return madeAt ? `${who}, ${shortDay(madeAt)}` : who
}

/** A map's date in full: "as of 31 December 1953" for "1953". */
export function formatAsOf(asOf: string): string {
  const date = parseDate(asOf)
  if (!date) return `as of ${asOf}`
  const month = date.month ?? 12
  // Day 0 of the next month is the last day of this one.
  const day = date.day ?? new Date(Date.UTC(date.year, month, 0)).getUTCDate()
  return `as of ${words({ year: date.year, month, day })}`
}

const ROLE_WORDS: Record<CitationRole, string> = {
  map_shows: "Shown on",
  map_omits: "Not on",
  states: "States",
  confirms: "Confirms",
}

/** What the source does for the claim, in words; undefined when not recorded. */
export function roleWords(role: CitationRole | undefined): string | undefined {
  return role === undefined ? undefined : ROLE_WORDS[role]
}

/** A citation's confidence as recorded, from 0 to 1: "0.8". */
export function confidenceWords(confidence: number): string {
  return `${String(Number(confidence.toFixed(2)))} of 1`
}

/** A citation as one line: what it does, the source, the place, the passage. */
export function citationLine(citation: Citation): string {
  const role = roleWords(citation.role)
  const source = role ? `${role} ${citation.source}` : citation.source
  const where =
    citation.locator === undefined ? source : `${source}, ${citation.locator}`
  return citation.quote === undefined
    ? `${where}.`
    : `${citation.quote} ${where}.`
}

/** What a map says about a line it shows: "Shown by August 1929". */
export function shownBy(citation: Citation): string | null {
  if (citation.role !== "map_shows" || citation.asOf === undefined) return null
  const date = parseDate(citation.asOf)
  return date ? `Shown by ${words(date)}` : null
}

export function goneYear(
  citations: readonly Pick<Citation, "role" | "asOf">[]
): number | null {
  const years = citations.flatMap((c) => {
    const year = c.role === "map_omits" ? c.asOf?.match(/^\d{4}/)?.[0] : null
    return year ? [Number(year)] : []
  })
  return years.length > 0 ? Math.min(...years) : null
}

export const goneWords = (year: number | null | undefined): string =>
  year == null ? "Line traced as gone" : `Line gone by ${year}`

/**
 * The ends or cuts proposed for a section that belong on one claim: an end on
 * Last seen, a cut on Geometry. Any other attribute has none.
 */
export function proposedEndsFor(
  section: Section,
  attribute: string
): ProposedEnd[] {
  const kind =
    attribute === LAST_SEEN_ATTRIBUTE
      ? "end"
      : attribute === GEOMETRY_ATTRIBUTE
        ? "cut"
        : null
  return section.proposedEnds.filter((end) => end.kind === kind)
}

/** Store's status words as a person reads them. */
const STATUS_WORDS: Record<string, string> = {
  under_construction: "Under construction",
  operational: "In operation",
}

/**
 * A status as a row, a card and Build date say it: "In operation", never
 * store's "operational". A word not listed reads with its first letter up
 * and no underscores.
 */
export function statusWords(value: string): string {
  const known = STATUS_WORDS[value]
  if (known) return known
  const plain = value.replaceAll("_", " ")
  return plain.charAt(0).toUpperCase() + plain.slice(1)
}

/** A claim's value as it is shown: a status in words, anything else as it is. */
export function valueWords(attribute: string, value: string): string {
  return attribute === "Status" ? statusWords(value) : value
}

/** The source Studio saves a value typed by hand under: no source is cited. */
export const BY_HAND_SOURCE = "Studio edit"

/** How many sources cite a claim. A value typed by hand cites none. */
export function citedCount(
  citations: readonly { source: string }[] | undefined
): number {
  return (citations ?? []).filter((c) => c.source !== BY_HAND_SOURCE).length
}

/**
 * A citation's source as History's link line names it: the source's title,
 * and for a map the date its content is as of ("Trunk gas lines map, 1937,
 * as of 31 December 1937").
 */
export function citationSourceWords(citation: Citation): string {
  return citation.asOf === undefined
    ? citation.source
    : `${citation.source}, ${formatAsOf(citation.asOf)}`
}

/** Where a reader can open a citation's source: its page, else a captured copy. */
export function citationHref(citation: Citation): string | undefined {
  return citation.url ?? citation.archiveUrl
}
