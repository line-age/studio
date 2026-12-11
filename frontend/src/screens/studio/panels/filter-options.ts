import { useMemo } from "react"
import { useShallow } from "zustand/react/shallow"

import {
  addedSpan,
  attributeNames,
  buildYear,
  buildYearSpan,
  canNarrow,
  companiesOf,
  diameterOf,
  filterCounts,
  firstSeenEditionId,
  lengthKm,
  optionCounts,
  passingWithout,
  proposedEndKinds,
  PROPOSED_ENDS,
  rangeNarrows,
  tracerNames,
  tracerOf,
  unknownAttributesOf,
  type PipelineSummary,
  type SectionCriteria,
} from "@/data/derive"
import type { Network } from "@/data/schema"

import { filterState, sectionFiltersPaused, type FilterState } from "../filters"
import { useCriteria, useStudioData } from "../studio-data"
import { useStudio } from "../studio-store"
import { recordOf } from "@/lib/records"

/** What the Filters panel's options are counted from. */
export interface FilterOptionsFrom {
  /** What the switch shows. */
  summaries: PipelineSummary[]
  network: Network
  owners: ReadonlyMap<string, readonly string[]>
  statesOf: NonNullable<SectionCriteria["statesOf"]>
  editionYears: ReadonlyMap<string, number>
  criteria: SectionCriteria
  s: FilterState
}

/**
 * What the Filters panel offers: each group's options with their counts, and
 * which groups show. Counted over what the switch shows, after every filter
 * but the group's own, and never following the map.
 */
// Stryker disable all: the hook only hands the screen's data to
// filterOptions; the screen tests show it, and filterOptions has its own.
export function useFilterOptions() {
  const { scoped, owners, network, statesOf, editionYears } = useStudioData()
  const criteria = useCriteria()
  const s = useStudio(useShallow(filterState))
  // Counted once for what is shown, not on every redraw.
  return useMemo(
    () =>
      filterOptions({
        summaries: scoped,
        network,
        owners,
        statesOf,
        editionYears,
        criteria,
        s,
      }),
    [scoped, network, owners, statesOf, editionYears, criteria, s]
  )
}
// Stryker restore all

/** The Filters panel's options, counted; see useFilterOptions. */
export function filterOptions({
  summaries,
  network,
  owners,
  statesOf,
  editionYears,
  criteria,
  s,
}: FilterOptionsFrom) {
  // On Pipelines the filters about a section on its own are not offered.
  const paused = sectionFiltersPaused(s)

  // Sections of the whole edition, after the other filters. They never
  // follow the map: moving it or opening the table does not change them.
  const counts = filterCounts(summaries, criteria)
  const matching =
    criteria.status === "all" ? counts.all : counts.status[criteria.status]

  // How many sections each group has to choose among: what passes every
  // filter but its own. A choice that leaves all of them narrows nothing.
  const keys = [
    "firstSeenEditions",
    "tracers",
    "states",
    "proposedEnd",
    "companies",
    "diameters",
    "unknownIn",
    "changedOnly",
  ] as const
  const totals = recordOf(keys, (key) =>
    passingWithout(summaries, criteria, key)
  )
  const among = (key: keyof typeof totals) => totals[key]
  const editionLabel = (id: string) =>
    network.editions.find((e) => e.id === id)?.label ?? id
  // Oldest first, as the list has them.
  const editions = optionCounts(
    summaries,
    criteria,
    "firstSeenEditions",
    (x) => {
      const first = firstSeenEditionId(x, editionYears)
      // A listed section is in an edition the network lists, so first is
      // never null here; the check is for the type.
      // Stryker disable next-line ConditionalExpression,ArrayDeclaration: as above
      return first === null ? [] : [first]
    }
  ).sort(
    // Each id is one of editionYears' own, so the 0 is never used.
    // Stryker disable next-line LogicalOperator: as above
    (a, b) => (editionYears.get(a.name) ?? 0) - (editionYears.get(b.name) ?? 0)
  )
  // Who traced each section. Named on the screen; chosen and linked by id.
  const names = tracerNames(network.sections)
  const tracerName = (id: string) =>
    names.get(id) ?? "Someone the data no longer names"
  const tracers = optionCounts(summaries, criteria, "tracers", tracerOf)
  const endCounts = new Map(
    optionCounts(summaries, criteria, "proposedEnd", proposedEndKinds).map(
      (o) => [o.name, o.count]
    )
  )
  const ends = PROPOSED_ENDS.map((kind) => ({
    name: String(kind),
    count: endCounts.get(kind) ?? 0,
  }))
  // The shortest and the longest line the switch shows, in whole km.
  const kms = summaries.flatMap((summary) => summary.sections.map(lengthKm))
  const lengths =
    kms.length > 0
      ? ([Math.floor(Math.min(...kms)), Math.ceil(Math.max(...kms))] as const)
      : null
  // The changed sections are the same ones counted with or without its own
  // filter, and the option's name is never read: only its count.
  const changed =
    // Stryker disable next-line StringLiteral: as above
    optionCounts(summaries, criteria, "changedOnly", (x) =>
      // Stryker disable next-line StringLiteral: as above
      x.changedSinceReview ? ["changed"] : []
    )[0]?.count ?? 0
  const states = optionCounts(
    summaries,
    criteria,
    "states",
    (x) => statesOf.get(x.id) ?? []
  )
  const companies = optionCounts(summaries, criteria, "companies", (x) =>
    companiesOf(x, owners)
  )
  const diameters = optionCounts(summaries, criteria, "diameters", (x) =>
    diameterOf(x, criteria.words)
  )
  // Like every other group: counted after the other filters, so a count
  // never promises sections the list would not show. In the order sections
  // list their attributes.
  const unknownCounts = new Map(
    optionCounts(summaries, criteria, "unknownIn", unknownAttributesOf).map(
      (o) => [o.name, o.count]
    )
  )
  const attributes = attributeNames(summaries).map((name) => ({
    name,
    count: unknownCounts.get(name) ?? 0,
  }))
  const span = buildYearSpan(summaries)
  const added = addedSpan(summaries)

  // Which groups show: on, or able to narrow what the switch shows.
  const show = {
    editions:
      !paused &&
      (s.firstSeenEditions.length > 0 ||
        canNarrow(editions, among("firstSeenEditions"))),
    tracers:
      !paused && (s.tracers.length > 0 || canNarrow(tracers, among("tracers"))),
    states:
      !paused && (s.states.length > 0 || canNarrow(states, among("states"))),
    length:
      !paused &&
      (s.lengthFrom !== null ||
        s.lengthTo !== null ||
        (lengths !== null && lengths[0] < lengths[1])),
    ends:
      !paused &&
      (s.proposedEnd.length > 0 || canNarrow(ends, among("proposedEnd"))),
    companies:
      s.companies.length > 0 || canNarrow(companies, among("companies")),
    diameters:
      s.diameters.length > 0 || canNarrow(diameters, among("diameters")),
    // A range narrows when the years differ, or some section has none (and
    // when none has one, they do not differ).
    built:
      s.builtFrom !== null ||
      s.builtTo !== null ||
      rangeNarrows(summaries, buildYear),
    added:
      s.addedFrom !== null ||
      s.addedTo !== null ||
      rangeNarrows(summaries, (x) => x.addedAt),
    unknownIn:
      s.unknownIn.length > 0 || canNarrow(attributes, among("unknownIn")),
    needsDecision:
      s.needsDecisionOnly ||
      (counts.needsDecision > 0 && counts.needsDecision < matching),
    changed:
      s.changedOnly || canNarrow([{ count: changed }], among("changedOnly")),
  }

  return {
    counts,
    matching,
    editions,
    editionLabel,
    tracers,
    tracerName,
    ends,
    lengths,
    changed,
    states,
    companies,
    diameters,
    attributes,
    span,
    added,
    show,
  }
}
