import { ruleFor } from "./edit-rules"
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
  const inherited =
    from.size === 1 ? claim.citations[0]?.inheritedFrom : undefined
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
            replaced: [],
            citations: claim.citations,
          },
        ]
  return [
    ...accepted,
    ...claim.proposals.map((p): ClaimEntry => ({
      ...(p.id ? { id: p.id } : {}),
      value: p.value,
      state: "proposed",
      replaced: [],
      citations: [p.citation],
    })),
  ]
}

/** What a row's rules need of a claim: its value and its period as written. */
export interface Stated {
  value: string
  valid?: string | null
}

/** A period in whole years; an open end is unbounded. */
export interface Period {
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
  return claims
    .map((claim, index) => ({ claim, index, period: rank(claim) }))
    .sort((a, b) => {
      if (a.period && b.period) {
        if (a.period.end !== b.period.end) return b.period.end - a.period.end
        if (a.period.start !== b.period.start)
          return b.period.start - a.period.start
      } else if (a.period || b.period) {
        return a.period ? -1 : 1
      }
      return a.index - b.index
    })
    .map((x) => x.claim)
}

const isPoint = (p: Period) => p.start === p.end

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

/**
 * Two accepted claims of a fact store allows one of at a time, with
 * different values, whose years overlap or are missing: the first such pair,
 * latest first. Claims whose years follow each other are history: none.
 */
export function contradiction<T extends Stated>(
  key: string,
  claims: readonly T[]
): [T, T] | null {
  if (allowsSeveral(key)) return null
  const ordered = latest(claims)
  for (let i = 0; i < ordered.length; i += 1) {
    for (let j = i + 1; j < ordered.length; j += 1) {
      const [a, b] = [ordered[i], ordered[j]]
      if (a.value === b.value) continue
      const [pa, pb] = [periodOf(a.valid), periodOf(b.valid)]
      if (!pa || !pb || overlaps(pa, pb)) return [a, b]
    }
  }
  return null
}

/**
 * A row's value: what holds now. For a fact store allows several of at once,
 * every value together, latest first; otherwise the latest claim's value.
 * null when there is none.
 */
export function shownValue(
  key: string,
  claims: readonly Stated[]
): string | null {
  const ordered = latest(claims)
  if (ordered.length === 0) return null
  if (!allowsSeveral(key)) return ordered[0].value
  return [...new Set(ordered.map((c) => c.value))].join(", ")
}

/** The one sentence a contradiction is told in, on the row's icon and in the window. */
export function disagreeWords([a, b]: readonly [Stated, Stated]): string {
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
    if (pair) for (const c of pair) marked.set(c, disagreeWords(pair))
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
export function differsFromPipeline(
  key: string,
  own: readonly Stated[],
  pipeline: readonly Stated[]
): boolean {
  if (own.length === 0 || pipeline.length === 0) return false
  if (allowsSeveral(key)) {
    return own.some((o) => !pipeline.some((p) => same(o.value, p.value)))
  }
  return !same(shownValue(key, own)!, shownValue(key, pipeline)!)
}

/** The sentence the warning icon says when a section's value is not its pipeline's. */
export function differsWords(key: string, pipeline: readonly Stated[]): string {
  const has = shownValue(key, pipeline)!
  return `Differs from the pipeline, which has ${has}${has.endsWith(".") ? "" : "."} One of the two may be wrong.`
}

/** A row's value, whose it is, and why it needs checking, if it does. */
export interface FactRow {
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
  pipeline: readonly Stated[] | null = null
): FactRow {
  const shown = own.length > 0 ? own : (pipeline ?? [])
  const pair = contradiction(key, shown)
  const differs =
    own.length > 0 &&
    pipeline !== null &&
    differsFromPipeline(key, own, pipeline)
  const notice = [
    differs ? differsWords(key, pipeline!) : null,
    pair ? disagreeWords(pair) : null,
  ]
    .filter(Boolean)
    .join(" ")
  return {
    value: shownValue(key, shown),
    ...(notice ? { notice } : {}),
    ...(own.length === 0 && shown.length > 0 ? { fromPipeline: true } : {}),
  }
}
