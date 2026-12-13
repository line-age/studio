import { create } from "zustand"

import { BY_HAND_SOURCE, MONTHS } from "./evidence"
import type { Claim, HistoryEntry, Network } from "./schema"

/*
 * History: who changed what, and when. Store serves no history yet (the
 * Activity plan's store side comes later), so only the sample has one: the
 * invented changes in its file, then what a person changed in this visit.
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

/** Entries, newest first, in one group per day. */
export function byDay(
  entries: readonly HistoryEntry[],
  now: Date
): { day: string; entries: HistoryEntry[] }[] {
  const days: { day: string; entries: HistoryEntry[] }[] = []
  for (const entry of entries) {
    const day = dayWords(new Date(entry.at), now)
    const last = days.at(-1)
    if (last?.day === day) last.entries.push(entry)
    else days.push({ day, entries: [entry] })
  }
  return days
}
