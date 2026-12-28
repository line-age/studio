import { GAS_WORDS, type NetworkWords } from "./network-words"
import { inBaseUnit, ruleFor } from "./edit-rules"
import type { Claim, ClaimEntry } from "./schema"

/*
 * A section's facts: every claim behind one row, and what the row and the
 * fact window say about them. Pure: no React, no store shapes.
 */

/**
 * Every claim behind a row, one entry each: accepted first, then proposed.
 * Store's detail keeps them apart; for data that folds them into one claim
 * (the sample), the claim is one accepted entry and each proposal one more.
 */
export function entriesOf(claim: Claim): ClaimEntry[] {
  if (claim.entries) return claim.entries
  // Wholly from the section's history: every citation names the same feature.
  const from = new Set(claim.citations.map((c) => c.inheritedFrom))
  const inherited = from.size === 1 ? [...from][0] : undefined
  const accepted: ClaimEntry[] =
    claim.value === null
      ? []
      : [
          {
            ...(claim.id ? { id: claim.id } : {}),
            value: claim.value,
            state: "accepted",
            ...(claim.valid ? { valid: claim.valid } : {}),
            ...(claim.madeAt ? { madeAt: claim.madeAt } : {}),
            ...(inherited ? { inheritedFrom: inherited } : {}),
            replaced: claim.replaced ?? [],
            ...(claim.replacedLine ? { replacedLine: claim.replacedLine } : {}),
            ...(claim.setBy ? { setBy: claim.setBy } : {}),
            citations: claim.citations,
          },
        ]
  return [
    ...accepted,
    ...claim.proposals.map((p): ClaimEntry => ({
      ...(p.id ? { id: p.id } : {}),
      value: p.value,
      state: "proposed",
      ...(p.foundBy ? { foundBy: p.foundBy } : {}),
      replaced: [],
      citations: [p.citation],
    })),
  ]
}

/**
 * What a row's rules need of a claim: its value and its period as written,
 * and for a quantity its number and unit where the data gives them apart.
 */
interface Stated {
  value: string
  valid?: string | null
  num?: number | null
  unit?: string | null
}

const SIZE_WORDS = /^(\d+(?:\.\d+)?)(?:\s+(\S+))?$/

/**
 * A quantity's size in its base unit: from its number and unit, or else from
 * its words ("12 in"), which is how Studio's own data gives it. null when it
 * has no unit store converts.
 */
function sizeOf(key: string, c: Stated): number | null {
  if (c.num !== undefined && c.num !== null) {
    return inBaseUnit(key, c.num, c.unit ?? null)
  }
  const words = SIZE_WORDS.exec(c.value.trim())
  return words ? inBaseUnit(key, Number(words[1]), words[2] ?? null) : null
}

/** A period in whole years; an open end is unbounded. */
interface Period {
  start: number
  end: number
}

const YEAR = /^(\d{4})(?:-\d{2}(?:-\d{2})?)?$/

const yearIn = (part: string): number | null => {
  const match = YEAR.exec(part.trim())
  return match ? Number(match[1]) : null
}

/**
 * A claim's period from store's text: a year ("1931", "1931-06"), a range
 * ("1929/1935"), an open start ("../1931") or an open end ("1940/.."). null
 * for none, or for a form Studio cannot read: it is never guessed.
 */
export function periodOf(valid: string | null | undefined): Period | null {
  if (!valid) return null
  const parts = valid.split("/")
  if (parts.length === 1) {
    const year = yearIn(parts[0])
    return year === null ? null : { start: year, end: year }
  }
  if (parts.length !== 2) return null
  const open = (part: string) => part === "" || part === ".."
  const [from, to] = parts
  if (open(from) && open(to)) return null
  const start = open(from) ? -Infinity : yearIn(from)
  const end = open(to) ? Infinity : yearIn(to)
  if (start === null || end === null || start > end) return null
  return { start, end }
}

/**
 * The claims in the order "holds now" reads them: the one in force latest
 * (latest end, then latest start) first; a claim with no readable period
 * after every one with a period. Ties keep the order given, which is
 * written last first.
 */
export function latest<T extends Stated>(claims: readonly T[]): T[] {
  const rank = (c: T) => periodOf(c.valid)
  return (
    claims
      .map((claim) => ({ claim, period: rank(claim) }))
      // The sort is stable: a tie keeps the order given.
      .sort((a, b) =>
        a.period && b.period
          ? b.period.end - a.period.end || b.period.start - a.period.start
          : Number(Boolean(b.period)) - Number(Boolean(a.period))
      )
      .map((x) => x.claim)
  )
}

const isPoint = (p: Period) => p.start === p.end

/** A status that began and has no end lasts until the next one begins. */
const inTurn = (key: string, a: Period, b: Period) =>
  key === "status" &&
  a.end === Infinity &&
  b.end === Infinity &&
  a.start !== b.start

/**
 * Whether two claims hold at the same time. A shared boundary year where one
 * ends and the other starts is a handover, not an overlap; a single year
 * inside or on the edge of another's range is.
 */
export function overlaps(a: Period, b: Period): boolean {
  const from = Math.max(a.start, b.start)
  const to = Math.min(a.end, b.end)
  return from < to || (from === to && (isPoint(a) || isPoint(b)))
}

/** Whether store allows several claims of this attribute at once (owner). */
export function allowsSeveral(key: string): boolean {
  return ruleFor(key)?.cardinality === "many"
}

/** Whether a section has one value of this fact for its whole life (`fixed_for_life`). */
function fixedForLife(key: string): boolean {
  return ruleFor(key)?.fixed_for_life === true
}

/**
 * Two accepted claims of a fact store allows one of at a time, with
 * different values, whose years overlap or are missing: the first such pair,
 * latest first. Claims whose years follow each other are history: none. A
 * fact fixed for a section's life (`fixed_for_life`) is store's rule instead: any
 * two different sizes disagree, whatever their years, compared in the base
 * unit, so 10 in and 254 mm agree; a size with no unit is never compared.
 */
export function contradiction<T extends Stated>(
  key: string,
  claims: readonly T[]
): [T, T] | null {
  if (allowsSeveral(key)) return null
  const ordered = latest(claims)
  if (fixedForLife(key)) {
    const sized = ordered.flatMap((c) => {
      const size = sizeOf(key, c)
      return size === null ? [] : [{ c, size }]
    })
    for (const [i, a] of sized.entries()) {
      const b = sized.slice(i + 1).find((x) => x.size !== a.size)
      if (b) return [a.c, b.c]
    }
    return null
  }
  for (const [i, a] of ordered.entries()) {
    for (const b of ordered.slice(i + 1)) {
      if (a.value === b.value) continue
      const [pa, pb] = [periodOf(a.valid), periodOf(b.valid)]
      if (!pa || !pb || (overlaps(pa, pb) && !inTurn(key, pa, pb)))
        return [a, b]
    }
  }
  return null
}

/**
 * A quantity row's number, in one unit, for sorting and comparing: the
 * rules file's first unit (254 mm is 10 in), a fact store does not convert as written (kV).
 * While its sources disagree it is the number of the one the row shows,
 * marked `conflict`. None for a fact that is not a quantity, and for Unknown:
 * never 0 for a value nobody gave.
 */
export function numberOf(
  key: string,
  claims: readonly Stated[]
): { num?: number; conflict?: true } {
  const rule = ruleFor(key)
  if (rule?.value_type !== "quantity") return {}
  const marked = contradiction(key, claims) ? { conflict: true as const } : {}
  const now = latest(claims)[0]
  if (now === undefined) return marked
  const num = rule.unit_factors ? sizeOf(key, now) : asWritten(now)
  return num === null ? marked : { num, ...marked }
}

/** A number as a claim gives it, or as its words begin. */
function asWritten(c: Stated): number | null {
  if (c.num !== undefined && c.num !== null) return c.num
  const words = SIZE_WORDS.exec(c.value.trim())
  return words ? Number(words[1]) : null
}

/**
 * A row's value: what holds now. For a fact store allows several of at once,
 * every value together, latest first; otherwise the latest claim's value.
 * null when there is none, or none that says anything.
 */
export function shownValue(
  key: string,
  claims: readonly Stated[]
): string | null {
  // A blank value says nothing: the fact is Unknown, never an empty field.
  const ordered = latest(claims.filter((c) => c.value.trim() !== ""))
  if (ordered.length === 0) return null
  if (!allowsSeveral(key)) return ordered[0].value
  return [...new Set(ordered.map((c) => c.value))].join(", ")
}

/** The one sentence a contradiction is told in, on the row's icon and in the window. */
export function disagreeWords(
  [a, b]: readonly [Stated, Stated],
  key?: string
): string {
  if (key !== undefined && fixedForLife(key)) {
    return `Sources disagree: ${a.value} and ${b.value}. A section has one size for its whole life.`
  }
  const dated = periodOf(a.valid) && periodOf(b.valid)
  return dated
    ? `Sources disagree: ${a.value} and ${b.value} hold for the same years.`
    : `Sources disagree: ${a.value} and ${b.value}, and not both say when.`
}

/**
 * The claims of one feature that contradict another of their attribute, each
 * with the sentence the warning icon says. `keyOf` gives store's key for an
 * attribute as Studio names it; an attribute with none is never marked.
 */
export function contradicting<
  T extends { attribute: string; value: string | null; valid?: string },
>(
  claims: readonly T[],
  keyOf: (attribute: string) => string | undefined
): Map<T, string> {
  const marked = new Map<T, string>()
  for (const attribute of new Set(claims.map((c) => c.attribute))) {
    const key = keyOf(attribute)
    const said = claims.filter(
      (c): c is T & { value: string } =>
        c.attribute === attribute && c.value !== null
    )
    const pair = key ? contradiction(key, said) : null
    if (pair) for (const c of pair) marked.set(c, disagreeWords(pair, key))
  }
  return marked
}

/** Name, owner and operator: a section's own, or else its pipeline's. */
export const FROM_PIPELINE_KEYS: Readonly<Record<string, string>> = {
  Name: "name",
  Owner: "owner",
  Operator: "operator",
}

const same = (a: string, b: string) =>
  a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase()

/**
 * Whether a section's own value is not what its pipeline has: for owner, one
 * of the section's owners is not among the pipeline's; otherwise the two
 * values that hold now differ. Compared as text, case and spaces ignored, so
 * a spelling variant counts as different.
 */
function differsFromPipeline(
  key: string,
  own: readonly Stated[],
  pipeline: readonly Stated[]
): boolean {
  if (own.length === 0 || pipeline.length === 0) return false
  if (allowsSeveral(key)) {
    return own.some((o) => !pipeline.some((p) => same(o.value, p.value)))
  }
  const mine = shownValue(key, own)
  const theirs = shownValue(key, pipeline)
  return mine !== null && theirs !== null && !same(mine, theirs)
}

/** The sentence the warning icon says when a section's value is not its pipeline's. */
function differsWords(has: string, w: NetworkWords = GAS_WORDS): string {
  return `Differs from the ${w.line}, which has ${has}${has.endsWith(".") ? "" : "."} One of the two may be wrong.`
}

/** A row's value, whose it is, and why it needs checking, if it does. */
interface FactRow {
  value: string | null
  notice?: string
  /** No value of its own: read from the section's pipeline. */
  fromPipeline?: true
}

/**
 * One row of a section from its own accepted claims and, for name, owner
 * and operator, its pipeline's (null when it is in none, or for any other
 * fact). Its own value is what it shows; with none, the pipeline's. A row
 * is marked when two of its claims disagree, when its own value is not its
 * pipeline's, or both: one icon, both sentences.
 */
export function factRow(
  key: string,
  own: readonly Stated[],
  pipeline: readonly Stated[] | null = null,
  w: NetworkWords = GAS_WORDS
): FactRow {
  const shown = own.length > 0 ? own : (pipeline ?? [])
  const pair = contradiction(key, shown)
  const theirs = pipeline !== null ? shownValue(key, pipeline) : null
  const differs = pipeline !== null && differsFromPipeline(key, own, pipeline)
  const notice = [
    differs && theirs !== null ? differsWords(theirs, w) : null,
    pair ? disagreeWords(pair, key) : null,
  ]
    .filter(Boolean)
    .join(" ")
  return {
    value: shownValue(key, shown),
    ...(notice ? { notice } : {}),
    ...(own.length === 0 && shown.length > 0 ? { fromPipeline: true } : {}),
  }
}

/** A status claim as Build date reads it: store's word, its period, and whether only maps cite it. */
interface StatusSaid extends Stated {
  /** Cited only to a map: it says a line was drawn, not when it was built. */
  mapOnly: boolean
}

const UNDER_CONSTRUCTION = "under_construction"
const OPERATIONAL = "operational"

/** The year a period says, from its start; an open start gives its end ("by"). */
const yearFrom = (p: Period) => (Number.isFinite(p.start) ? p.start : p.end)

/**
 * A section's Build date, worked out from its accepted status claims (R5):
 * under construction in a year and in operation from a later one read
 * "1939 to 1940"; under construction alone "Under construction in 1939"; in
 * operation alone "In service by 1940". Only those two words count, never a
 * status cited only to a map, and never one with no period. A period Studio
 * cannot read is given as written. With several, the latest construction and
 * the earliest operation are read. null when none fills it.
 */
export function buildDateOf<T extends StatusSaid>(
  claims: readonly T[]
): { value: string; from: T[] } | null {
  const usable = claims.filter((c) => !c.mapOnly && c.valid)
  const building = latest(
    usable.filter((c) => c.value === UNDER_CONSTRUCTION)
  )[0]
  const running = usable
    .filter((c) => c.value === OPERATIONAL)
    .map((c) => ({ c, p: periodOf(c.valid) }))
    .sort((a, b) =>
      a.p && b.p ? yearFrom(a.p) - yearFrom(b.p) : a.p ? -1 : b.p ? 1 : 0
    )[0]?.c
  const at = (c: T) => {
    const p = periodOf(c.valid)
    return p ? yearFrom(p) : null
  }
  if (building && running) {
    const [from, to] = [at(building), at(running)]
    if (from !== null && to !== null && from < to) {
      return { value: `${from} to ${to}`, from: [building, running] }
    }
  }
  if (running) {
    const year = at(running)
    return {
      value:
        year !== null
          ? `In service by ${year}`
          : `In service, ${running.valid}`,
      from: [running],
    }
  }
  if (building) {
    const year = at(building)
    return {
      value:
        year !== null
          ? `Under construction in ${year}`
          : `Under construction, ${building.valid}`,
      from: [building],
    }
  }
  return null
}

/**
 * The years a Build date row covers, for the filter (R9): "1939 to 1940" is
 * 1939 to 1940; "In service by 1940" is 1940 or earlier; any other words with
 * a year are that year. null with no year.
 */
export function buildSpanOf(
  words: string | null
): { from: number; to: number } | null {
  if (words === null) return null
  const range = /^(\d{4}) to (\d{4})$/.exec(words)
  if (range) return { from: Number(range[1]), to: Number(range[2]) }
  const year = Number(/\d{4}/.exec(words)?.[0])
  if (!year) return null
  return /^In service by /.test(words)
    ? { from: -Infinity, to: year }
    : { from: year, to: year }
}
