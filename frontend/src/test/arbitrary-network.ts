import { sizeRow } from "./size-row"
import fc from "fast-check"

import {
  NO_CRITERIA,
  ownersBySection,
  type SectionCriteria,
} from "@/data/derive"
import { wordsOf } from "@/data/network-words"
import { parseNetwork, type Network } from "@/data/schema"
import { requiredFor } from "@/data/status"
import { statesBySection } from "@/data/us-states"
import {
  filterCriteria,
  filterState,
  type FilterState,
} from "@/screens/studio/filters"
import { useStudio } from "@/screens/studio/studio-store"

/*
 * Small invented networks for property tests: a few editions, pipelines and
 * sections, each section with any mix of cited, Unknown and proposed claims,
 * in a pipeline or in none, changed or not. Values come from short lists so
 * that two sections often share one, as real ones do. Everything is made up.
 */

const OWNERS = ["Alder Gas Co.", "Birch Fuel Co.", "Cedar Gas Co."]
const DIAMETERS = ["6 in", "8 in", "12 in"]
const DAYS = ["2026-10-01", "2026-10-05", "2026-11-12"]

const line = (x: number, y: number, dx: number, dy: number) => ({
  type: "LineString" as const,
  coordinates: [
    [x, y],
    [x + dx, y + dy],
  ],
})

/** A claim: cited, Unknown, or Unknown with a value proposed. */
const claimOf = (attribute: string, values: readonly string[]) =>
  fc.oneof(
    fc.constantFrom(...values).map((value) => ({
      attribute,
      value,
      citations: [{ source: "Invented Gas Review", role: "states" as const }],
    })),
    fc.constant({ attribute, value: null }),
    fc.constantFrom(...values).map((value) => ({
      attribute,
      value: null,
      proposals: [{ value, citation: { source: "Invented trunk map" } }],
    }))
  )

/** In service from a year, said by a text: what Build date reads. */
const inService = fc.integer({ min: 1920, max: 1960 }).map((year) => ({
  attribute: "Status",
  value: "operational",
  valid: String(year),
  citations: [{ source: "Invented Gas Review", role: "states" as const }],
}))

const sectionOf = (
  index: number,
  editionIds: readonly string[],
  pipelineIds: readonly string[]
) =>
  fc
    .record({
      pipelineId: fc.option(
        fc.constantFrom(...(pipelineIds.length ? pipelineIds : ["-"])),
        {
          nil: null,
        }
      ),
      editionIds: fc.subarray([...editionIds], { minLength: 1 }),
      at: fc.tuple(
        fc.integer({ min: -20, max: 20 }),
        fc.integer({ min: -20, max: 20 }),
        fc.integer({ min: 1, max: 3 }),
        fc.integer({ min: -2, max: 2 })
      ),
      diameter: fc.option(claimOf("Diameter", DIAMETERS), { nil: undefined }),
      owner: fc.option(claimOf("Owner", OWNERS), { nil: undefined }),
      built: fc.option(inService, { nil: undefined }),
      changed: fc.boolean(),
      addedAt: fc.option(fc.constantFrom(...DAYS), { nil: undefined }),
      proposedFor: fc.option(
        fc.constantFrom(...(pipelineIds.length ? pipelineIds : ["-"])),
        {
          nil: undefined,
        }
      ),
      tracer: fc.option(fc.constantFrom("a1", "a2"), { nil: undefined }),
    })
    .map((s) => ({
      id: `s-${index}`,
      code: `S-${String(index).padStart(4, "0")}`,
      name: null,
      pipelineId: pipelineIds.length ? s.pipelineId : null,
      editionIds: s.editionIds,
      geometry: line(...s.at),
      claims: [s.diameter, s.owner, s.built].filter((c) => c !== undefined),
      changedSinceReview: s.changed,
      ...(s.addedAt ? { addedAt: s.addedAt } : {}),
      ...(s.tracer
        ? { tracedBy: { id: s.tracer, name: `Tracer ${s.tracer}` } }
        : {}),
      proposedMemberships:
        s.proposedFor && pipelineIds.length && s.pipelineId === null
          ? [{ id: `pm-${index}`, pipelineId: s.proposedFor, score: 0.5 }]
          : [],
    }))

/** An invented network of up to `most` sections. */
export const arbitraryNetwork = (most = 8): fc.Arbitrary<Network> =>
  fc
    .record({
      years: fc.uniqueArray(fc.integer({ min: 1925, max: 1960 }), {
        minLength: 1,
        maxLength: 3,
      }),
      pipelines: fc.integer({ min: 0, max: 3 }),
      sections: fc.integer({ min: 0, max: most }),
    })
    .chain(({ years, pipelines, sections }) => {
      const editions = years.map((year) => ({
        id: `ed-${year}`,
        year,
        label: `${year} edition`,
      }))
      const pipelineIds = Array.from({ length: pipelines }, (_, i) => `p-${i}`)
      return fc
        .tuple(
          ...Array.from({ length: sections }, (_, i) =>
            sectionOf(
              i,
              editions.map((e) => e.id),
              pipelineIds
            )
          )
        )
        .map((list) =>
          parseNetwork({
            version: 1,
            name: "Invented network",
            editions,
            pipelines: pipelineIds.map((id, i) => ({
              id,
              code: `P-${String(i).padStart(3, "0")}`,
              name: i === 0 ? null : `Invented line ${i}`,
            })),
            sections: list,
          })
        )
    })

/**
 * A filter left off three times in four, as a person sets one or two at a
 * time: with every one on at once, nearly every list would be empty.
 */
const sometimes = <T>(on: fc.Arbitrary<T>, off: T): fc.Arbitrary<T> =>
  fc.oneof(
    { arbitrary: fc.constant(off), weight: 3 },
    { arbitrary: on, weight: 1 }
  )

const some = <T>(values: readonly T[]) =>
  sometimes(fc.subarray([...values], { minLength: 1 }), [] as T[])

/** Filters a person could set on this network: any mix, mostly few on. */
const arbitraryFilters = (network: Network): fc.Arbitrary<FilterState> =>
  fc
    .record({
      status: sometimes(
        fc.constantFrom(
          "not-started" as const,
          "in-progress" as const,
          "sufficient" as const,
          "done" as const
        ),
        "all" as const
      ),
      needsDecisionOnly: sometimes(fc.constant(true), false),
      changedOnly: sometimes(fc.constant(true), false),
      companies: some(OWNERS),
      rows: some(DIAMETERS).map((sizes) =>
        sizes.length > 0 ? [sizeRow(...sizes)] : []
      ),
      unknownIn: some(["Owner", "Diameter", "Build date"]),
      builtFrom: sometimes(fc.integer({ min: 1920, max: 1960 }), null),
      builtTo: sometimes(fc.integer({ min: 1920, max: 1960 }), null),
      addedFrom: sometimes(fc.constantFrom(...DAYS), null),
      addedTo: sometimes(fc.constantFrom(...DAYS), null),
      firstSeenEditions: some(network.editions.map((e) => e.id)),
      tracers: some(["a1", "a2"]),
    })
    // Only the fields the filters read, so a failing case prints short.
    .map((on) => filterState({ ...filtersOff(), ...on }))

/** What the list, the map and the counts ask of a section under these filters. */
export function criteriaFor(
  network: Network,
  s: FilterState,
  statesOf: NonNullable<SectionCriteria["statesOf"]> = statesBySection(
    network.sections
  )
): SectionCriteria {
  const words = wordsOf(network)
  return {
    ...NO_CRITERIA,
    ...filterCriteria(s),
    owners: ownersBySection(network),
    editionYears: new Map(network.editions.map((e) => [e.id, e.year])),
    statesOf,
    rule: requiredFor(words),
    words,
  }
}

/** Every filter off, on All: a fresh screen. */
export const filtersOff = (): FilterState =>
  filterState({ ...useStudio.getInitialState(), scope: "all" })

/** A network with filters a person could set on it. */
export const arbitraryFiltered = (most = 8) =>
  arbitraryNetwork(most).chain((network) =>
    fc.tuple(fc.constant(network), arbitraryFilters(network))
  )
