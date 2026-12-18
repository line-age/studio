import fc from "fast-check"
import { describe, expect, it } from "vitest"

import { FILTERS, type FilterState } from "@/screens/studio/filters"
import {
  arbitraryFiltered,
  arbitraryNetwork,
  criteriaFor,
  filtersOff,
} from "@/test/arbitrary-network"

import {
  companiesOf,
  diameterOf,
  editionRows,
  filterCounts,
  optionCounts,
  sectionMatches,
  summarise,
  tracerOf,
  unknownAttributesOf,
  type SectionCriteria,
} from "./derive"
import type { Network } from "./schema"
import {
  STATUSES,
  claimWaiting,
  groupStatus,
  needsDecision,
  sectionStatus,
} from "./status"

/*
 * The rules behind the numbers a person sees, on any small invented network:
 * what the list groups, what it counts, and what a filter does. Each property
 * is something a person relies on when they read a count.
 */

const sum = (counts: Record<string, number>) =>
  Object.values(counts).reduce((a, b) => a + b, 0)

const idsOf = (rows: { sections: { id: string }[] }[]) =>
  rows.flatMap((row) => row.sections.map((s) => s.id)).sort()

const everyId = (network: Network) => network.sections.map((s) => s.id).sort()

/** The sections the list shows under these filters. */
const shown = (network: Network, s: FilterState) => {
  const criteria = criteriaFor(network, s)
  return new Set(
    network.sections.filter((x) => sectionMatches(x, criteria)).map((x) => x.id)
  )
}

describe("the list's rows", () => {
  it("puts every section in exactly one group by first seen", () => {
    fc.assert(
      fc.property(arbitraryNetwork(), (network) => {
        expect(idsOf(editionRows(network))).toEqual(everyId(network))
      })
    )
  })

  it("puts every section once, in its pipeline or among the unplaced, on All", () => {
    fc.assert(
      fc.property(arbitraryNetwork(), (network) => {
        const rows = summarise(network, undefined, "all")
        // A proposed pipeline's row shows again sections that are unplaced:
        // the pipelines and the unplaced groups hold each section once.
        expect(idsOf(rows.filter((r) => r.kind !== "proposed"))).toEqual(
          everyId(network)
        )
        for (const row of rows.filter((r) => r.kind === "pipeline")) {
          expect(row.sections.every((s) => s.pipelineId === row.id)).toBe(true)
        }
      })
    )
  })

  it("counts each row's statuses to its sections, and says them in one word", () => {
    fc.assert(
      fc.property(arbitraryNetwork(), (network) => {
        for (const row of summarise(network)) {
          expect(sum(row.statusCounts)).toBe(row.sections.length)
          expect(row.done).toBe(row.statusCounts.done)
          expect(row.status).toBe(groupStatus(row.statusCounts))
          expect(row.needsDecision).toBe(row.sections.some(needsDecision))
          expect(row.changed).toBe(
            row.sections.some((s) => s.changedSinceReview)
          )
        }
      })
    )
  })
})

describe("the counts", () => {
  it("count every section once, by its status, with no filter on", () => {
    fc.assert(
      fc.property(arbitraryNetwork(), (network) => {
        const criteria = criteriaFor(network, filtersOff())
        const counts = filterCounts(editionRows(network), criteria)
        expect(counts.all).toBe(network.sections.length)
        for (const status of STATUSES) {
          expect(counts.status[status]).toBe(
            network.sections.filter(
              (s) => sectionStatus(s, criteria.rule) === status
            ).length
          )
        }
        expect(counts.needsDecision).toBe(
          network.sections.filter(claimWaiting).length
        )
      })
    )
  })

  it("add the statuses up to the total, whatever the filters", () => {
    fc.assert(
      fc.property(arbitraryFiltered(), ([network, s]) => {
        const counts = filterCounts(
          editionRows(network),
          criteriaFor(network, s)
        )
        expect(sum(counts.status)).toBe(counts.all)
        expect(counts.needsDecision).toBeLessThanOrEqual(counts.all)
      })
    )
  })

  it("match the sections the list shows, whatever the filters", () => {
    fc.assert(
      fc.property(arbitraryFiltered(), ([network, s]) => {
        const counts = filterCounts(
          editionRows(network),
          criteriaFor(network, s)
        )
        const matching =
          s.status === "all" ? counts.all : counts.status[s.status]
        expect(matching).toBe(shown(network, s).size)
      })
    )
  })
})

describe("a filter", () => {
  it("never adds a section: turning any one off keeps every section shown", () => {
    fc.assert(
      fc.property(arbitraryFiltered(), ([network, s]) => {
        const before = shown(network, s)
        for (const filter of FILTERS) {
          const after = shown(network, { ...s, ...filter.off })
          for (const id of before) expect(after.has(id), filter.key).toBe(true)
        }
      })
    )
  })

  it("with every filter off, shows every section", () => {
    fc.assert(
      fc.property(arbitraryNetwork(), (network) => {
        expect(shown(network, filtersOff()).size).toBe(network.sections.length)
      })
    )
  })

  it("shows as many sections as its option's count said, in each group", () => {
    fc.assert(
      fc.property(arbitraryFiltered(), ([network, s]) => {
        const criteria = criteriaFor(network, s)
        const rows = editionRows(network)
        const groups: [
          "companies" | "diameters" | "unknownIn" | "tracers",
          Parameters<typeof optionCounts>[3],
        ][] = [
          ["companies", (x) => companiesOf(x, criteria.owners ?? new Map())],
          ["diameters", (x) => diameterOf(x, criteria.words)],
          ["unknownIn", unknownAttributesOf],
          ["tracers", tracerOf],
        ]
        for (const [key, valuesOf] of groups) {
          for (const option of optionCounts(rows, criteria, key, valuesOf)) {
            const picked: SectionCriteria = {
              ...criteria,
              [key]: [option.name],
            }
            expect(
              network.sections.filter((x) => sectionMatches(x, picked)).length,
              `${key} ${option.name}`
            ).toBe(option.count)
          }
        }
      })
    )
  })
})
