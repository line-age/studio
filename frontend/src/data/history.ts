import { create } from "zustand"

import { BUILD_DATE_ATTRIBUTE } from "./derive"
import type { DetailLookup } from "./detail"
import {
  BY_HAND_SOURCE,
  formatValid,
  finderName,
  foundWords,
  MONTHS,
  valueWords,
} from "./evidence"
import { entriesOf } from "./facts"
import type {
  Citation,
  Claim,
  ClaimEntry,
  Geometry,
  HistoryEntry,
  Network,
  Pipeline,
  Section,
  SectionLink,
} from "./schema"

/*
 * History: who changed what, and when. Two kinds of line. A change: the
 * sample's invented ones and what a person changed in this visit (store
 * serves no log of changes yet). And the record: every claim the data holds
 * about the thing, as the claim says who found, set or accepted it and
 * when, with its citations, and the section's links to other sections.
 * Pure, apart from the visit's own list.
 */

/** What a timeline is about: the thing Details shows. */
export type HistoryOf =
  | { kind: "section"; id: string }
  | { kind: "pipeline"; id: string }
  | { kind: "set"; id: "all" | "unplaced" }
  | { kind: "selection"; ids: ReadonlySet<string> }

/** The changes made in this visit, newest last. Gone on a reload. */
export const useVisitHistory = create<{
  entries: HistoryEntry[]
  add: (entries: readonly HistoryEntry[]) => void
}>((set) => ({
  entries: [],
  add: (entries) => set((s) => ({ entries: [...s.entries, ...entries] })),
}))

let made = 0

/** Typed by a person in Studio: its one citation is the "Studio edit" source. */
const byHand = (claim: Claim) =>
  claim.citations.some((c) => c.source === BY_HAND_SOURCE)

/**
 * The values a person typed between two reads of the same network, one entry
 * each, made at `at`. A value read from the pipeline is the pipeline's
 * change, never its sections'.
 */
export function editsBetween(
  before: Network,
  after: Network,
  at: Date
): HistoryEntry[] {
  const changed = (
    kind: "section" | "pipeline",
    id: string,
    was: readonly Claim[],
    now: readonly Claim[]
  ): HistoryEntry[] =>
    now.flatMap((claim) => {
      if (claim.fromPipeline || !byHand(claim)) return []
      const old = was.find(
        (c) => c.attribute === claim.attribute && !c.fromPipeline
      )
      if (old && old.value === claim.value && byHand(old)) return []
      made += 1
      return [
        {
          id: `visit-${made}`,
          at: at.toISOString(),
          who: { kind: "you" },
          verb: "set",
          fact: claim.attribute,
          thing: { kind, id },
          value: claim.value ?? "Unknown",
        },
      ]
    })
  const sections = new Map(before.sections.map((s) => [s.id, s]))
  const pipelines = new Map(before.pipelines.map((p) => [p.id, p]))
  return [
    ...after.pipelines.flatMap((p) => {
      const was = pipelines.get(p.id)
      return was && was.claims !== p.claims
        ? changed("pipeline", p.id, was.claims, p.claims)
        : []
    }),
    ...after.sections.flatMap((s) => {
      const was = sections.get(s.id)
      return was?.claims && s.claims && was.claims !== s.claims
        ? changed("section", s.id, was.claims, s.claims)
        : []
    }),
  ]
}

/** Whether an entry is about the thing, or about one of its sections. */
export function historyOf(
  entries: readonly HistoryEntry[],
  of: HistoryOf,
  network: Pick<Network, "sections">
): HistoryEntry[] {
  const pipelineOf = new Map(network.sections.map((s) => [s.id, s.pipelineId]))
  const sectionIn = (id: string, test: (pipeline: string | null) => boolean) =>
    pipelineOf.has(id) && test(pipelineOf.get(id) ?? null)
  const about = (entry: HistoryEntry): boolean => {
    const { thing, to } = entry
    switch (of.kind) {
      case "section":
        return thing.kind === "section" && thing.id === of.id
      case "pipeline":
        return (
          (thing.kind === "pipeline" && thing.id === of.id) ||
          to?.id === of.id ||
          (thing.kind === "section" && sectionIn(thing.id, (p) => p === of.id))
        )
      case "set":
        return (
          of.id === "all" ||
          (thing.kind === "section" && sectionIn(thing.id, (p) => p === null))
        )
      case "selection":
        return thing.kind === "section" && of.ids.has(thing.id)
    }
  }
  return entries
    .filter(about)
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
}

/** A thing a line is about, or points to. */
type Thing = { kind: "section" | "pipeline"; id: string }

/**
 * One line of History, a change or a claim, before names are put to its
 * things. `at` null: the data gives no date (the "Undated" group).
 */
export interface TimelineItem {
  id: string
  at: Date | null
  /** Whether `at` carries a time of day; a claim has only its day. */
  timed: boolean
  /** Its mark: a person, a person's accept, the Agent or a tool, sections, or no one recorded. */
  kind: "person" | "accepted" | "agent" | "sections" | "recorded"
  /** Who, as recorded; none when the data does not say. */
  who?: string
  verb: string
  fact?: string
  thing: Thing
  /** What the sentence ends on: a pipeline, a linked section, an edition. */
  to?: { words: string } | Thing
  /** The grey words before `to`: "to", "from the", "is the same section as". */
  toVerb?: string
  value?: string
  /** The period the claim holds for, in words. */
  period?: string
  /** Values this claim took the place of. */
  replaced?: readonly string[]
  /** The traced line it took the place of, to draw on the map. */
  replacedLine?: Geometry
  /** Who found a claim a person accepted, and when: "Found by cite, 3 Dec 2026". */
  found?: string
  citations?: readonly Citation[]
  /** The sources are still being read, or could not be. */
  reading?: "loading" | "failed"
}

/** A change as History shows it. */
function changeItem(entry: HistoryEntry): TimelineItem {
  const who =
    entry.who.kind === "you"
      ? "You"
      : entry.who.kind === "agent"
        ? "The Agent"
        : (entry.who.name ?? "Someone")
  return {
    id: entry.id,
    at: new Date(entry.at),
    timed: true,
    kind:
      entry.who.kind === "agent" ? "agent" : entry.fact ? "person" : "sections",
    who,
    verb: entry.verb,
    ...(entry.fact ? { fact: entry.fact } : {}),
    thing: entry.thing,
    ...(entry.to ? { to: entry.to, toVerb: "to" } : {}),
    ...(entry.value ? { value: entry.value } : {}),
  }
}

/** A day as the data gives it ("2026-11-13"), read as that local day. */
function dayOf(day: string | undefined): Date | null {
  const m = day?.match(/^(\d{4})-(\d{2})-(\d{2})/)
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null
}

/** How a section's link reads between the two sections' names. */
const RELATION_WORDS: Record<SectionLink["relation"], string> = {
  same_as: "is the same section as",
  overlaps: "overlaps",
  cut_from: "was cut from",
  cut_into: "was cut into",
}

/**
 * When a claim became known: its review's time when store keeps one (a time
 * of day comes with it), else the day the claim was made.
 */
function knownAt(entry: ClaimEntry): { at: Date | null; timed: boolean } {
  const reviewed = entry.acceptedAt
  if (reviewed && reviewed.length > 10 && !Number.isNaN(Date.parse(reviewed)))
    return { at: new Date(reviewed), timed: true }
  return { at: dayOf(reviewed ?? entry.madeAt), timed: false }
}

/**
 * One accepted claim of a thing as a line. A claim a tool found and a person
 * accepted is said by who accepted it, when they did, with who found it and
 * when under it; a value a person typed is "set"; a found claim no one
 * reviewed is "found". A proposed claim is never a line (R1).
 */
function claimItem(
  thing: Thing,
  attribute: string,
  entry: ClaimEntry,
  key: string
): TimelineItem {
  const accepted =
    entry.setBy === undefined &&
    entry.foundBy !== undefined &&
    entry.acceptedBy !== undefined
  const finder =
    entry.foundBy && finderName(entry.foundBy).replace(/^the /, "The ")
  const who = accepted ? entry.acceptedBy : (entry.setBy ?? finder)
  const verb = accepted
    ? "accepted"
    : entry.setBy
      ? "set"
      : entry.foundBy
        ? "found"
        : "recorded"
  const { at, timed } = accepted
    ? knownAt(entry)
    : { at: dayOf(entry.madeAt), timed: false }
  const found =
    accepted && entry.foundBy
      ? `Found by ${foundWords(entry.foundBy, entry.madeAt)}`
      : undefined
  return {
    id: key,
    at,
    timed,
    kind: accepted
      ? "accepted"
      : entry.setBy
        ? "person"
        : entry.foundBy
          ? "agent"
          : "recorded",
    ...(who ? { who } : {}),
    verb,
    fact: attribute,
    thing,
    value: valueWords(attribute, entry.value),
    ...(entry.valid ? { period: formatValid(entry.valid) } : {}),
    ...(entry.replaced.length > 0
      ? { replaced: entry.replaced.map((v) => valueWords(attribute, v)) }
      : {}),
    ...(entry.replacedLine ? { replacedLine: entry.replacedLine } : {}),
    ...(found ? { found } : {}),
    citations: entry.citations.filter((c) => c.source !== BY_HAND_SOURCE),
  }
}

/** Every claim of one thing as lines; a row worked out or read elsewhere is not one. */
function claimItems(thing: Thing, claims: readonly Claim[]): TimelineItem[] {
  return claims.flatMap((claim) => {
    if (claim.fromPipeline || claim.attribute === BUILD_DATE_ATTRIBUTE)
      return []
    return entriesOf(claim).flatMap((entry, i) =>
      entry.fromPipeline || entry.state !== "accepted"
        ? []
        : [
            claimItem(
              thing,
              claim.attribute,
              entry,
              `${thing.id}-${claim.id ?? claim.attribute}-${entry.id ?? i}`
            ),
          ]
    )
  })
}

/** The first edition that shows a section, in words: "1931 edition". */
function firstEdition(
  section: Section,
  editions: Network["editions"]
): string | undefined {
  return editions
    .filter((e) => section.editionIds.includes(e.id))
    .sort((a, b) => a.year - b.year)[0]?.label
}

/**
 * A section's record: its tracing, its claims and its links. While its
 * detail is not read yet, its values show, saying the sources are on the
 * way.
 */
function sectionRecord(
  section: Section,
  network: Pick<Network, "editions">,
  details: DetailLookup,
  reading: (id: string) => "loading" | "failed" | undefined
): TimelineItem[] {
  const thing: Thing = { kind: "section", id: section.id }
  const edition = firstEdition(section, network.editions)
  const detail = details(section)
  const tracer =
    detail?.firstTracer === undefined
      ? detail && section.tracedBy?.name
      : detail.firstTracer
  const traced: TimelineItem[] = section.addedAt
    ? [
        {
          id: `${section.id}-traced`,
          at: dayOf(section.addedAt),
          timed: false,
          kind: "sections",
          ...(tracer ? { who: tracer } : {}),
          verb: "traced",
          thing,
          ...(edition ? { to: { words: edition }, toVerb: "from the" } : {}),
        },
      ]
    : []
  if (!detail) {
    const state = reading(section.id) ?? "loading"
    return [
      ...traced,
      ...section.values.flatMap((v): TimelineItem[] =>
        v.value === null ||
        v.fromPipeline ||
        v.attribute === BUILD_DATE_ATTRIBUTE
          ? []
          : [
              {
                id: `${section.id}-${v.attribute}-value`,
                at: null,
                timed: false,
                kind: "recorded",
                verb: "recorded",
                fact: v.attribute,
                thing,
                value: valueWords(v.attribute, v.value),
                reading: state,
              },
            ]
      ),
    ]
  }
  // A proposed link is not known yet: it waits in Details (R1).
  const links = (detail.links ?? [])
    .filter((link) => link.status !== "proposed" && !link.gone)
    .map((link): TimelineItem => ({
      id: `${section.id}-link-${link.id}`,
      at: null,
      timed: false,
      kind: "sections",
      verb: RELATION_WORDS[link.relation],
      thing,
      to: { kind: "section", id: link.otherSectionId },
    }))
  return [...traced, ...claimItems(thing, detail.claims), ...links]
}

/**
 * Every claim the data holds about a section, or a pipeline and its
 * sections, as History's lines. Nothing for a set or a selection.
 */
export function recordOf(
  of: HistoryOf,
  network: Pick<Network, "editions" | "pipelines" | "sections">,
  details: DetailLookup,
  reading: (id: string) => "loading" | "failed" | undefined = () => undefined
): TimelineItem[] {
  if (of.kind === "section") {
    const section = network.sections.find((s) => s.id === of.id)
    return section ? sectionRecord(section, network, details, reading) : []
  }
  if (of.kind !== "pipeline") return []
  const pipeline: Pipeline | undefined = network.pipelines.find(
    (p) => p.id === of.id
  )
  return [
    ...(pipeline
      ? claimItems({ kind: "pipeline", id: pipeline.id }, pipeline.claims)
      : []),
    ...network.sections
      .filter((s) => s.pipelineId === of.id)
      .flatMap((s) => sectionRecord(s, network, details, reading)),
  ]
}

/**
 * The changes and the record as one timeline, newest first, undated last.
 * A claim typed by hand that a change already tells of is left to the
 * change, which has its time.
 */
export function timeline(
  changes: readonly HistoryEntry[],
  record: readonly TimelineItem[]
): TimelineItem[] {
  const told = new Set(
    changes.map((c) => `${c.thing.kind}:${c.thing.id}:${c.fact}:${c.value}`)
  )
  const kept = record.filter(
    (item) =>
      !(
        item.citations !== undefined &&
        item.citations.length === 0 &&
        told.has(
          `${item.thing.kind}:${item.thing.id}:${item.fact}:${item.value}`
        )
      )
  )
  const time = (item: TimelineItem) => item.at?.getTime() ?? -Infinity
  return [...changes.map(changeItem), ...kept].sort((a, b) => time(b) - time(a))
}

const dayKey = (date: Date) =>
  `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`

/** "Today", "Yesterday", then a date: "3 Dec 2026". */
function dayWords(at: Date, now: Date): string {
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (dayKey(at) === dayKey(now)) return "Today"
  if (dayKey(at) === dayKey(yesterday)) return "Yesterday"
  return `${at.getDate()} ${MONTHS[at.getMonth()].slice(0, 3)} ${at.getFullYear()}`
}

/** The time of day an entry was made: "14:20". */
export function timeWords(at: Date): string {
  const two = (n: number) => String(n).padStart(2, "0")
  return `${two(at.getHours())}:${two(at.getMinutes())}`
}

/** When a change was made, as a reader says it: "Today 14:20", "3 Dec 2026 09:12". */
export function dayAndTime(at: Date, now: Date): string {
  return `${dayWords(at, now)} ${timeWords(at)}`
}

/** The group of lines the data gives no date for. */
export const UNDATED = "Undated"

/** Lines, newest first, in one group per day; the undated ones last. */
export function byDay(
  entries: readonly TimelineItem[],
  now: Date
): { day: string; entries: TimelineItem[] }[] {
  const days: { day: string; entries: TimelineItem[] }[] = []
  for (const entry of entries) {
    const day = entry.at ? dayWords(entry.at, now) : UNDATED
    const last = days.at(-1)
    if (last?.day === day) last.entries.push(entry)
    else days.push({ day, entries: [entry] })
  }
  return days
}
