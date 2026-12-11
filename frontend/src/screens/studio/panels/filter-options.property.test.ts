import fc from "fast-check"
import { describe, expect, it } from "vitest"

import { editionRows, ownersBySection } from "@/data/derive"
import type { Network } from "@/data/schema"
import { statesBySection } from "@/data/us-states"
import { arbitraryFiltered, criteriaFor } from "@/test/arbitrary-network"

import type { FilterState } from "../filters"
import { filterOptions } from "./filter-options"

/*
 * What the Filters panel promises, on any small invented network: a count
 * beside an option is how many sections picking it would show, and a group
 * that hides could not have narrowed the list.
 */

const optionsOf = (network: Network, s: FilterState) => {
  const statesOf = statesBySection(network.sections)
  return filterOptions({
    summaries: editionRows(network),
    network,
    owners: ownersBySection(network),
    statesOf,
    editionYears: new Map(network.editions.map((e) => [e.id, e.year])),
    criteria: criteriaFor(network, s, statesOf),
    s,
  })
}

/** Each group's options, and the filter field that picks one. */
const GROUPS = [
  ["companies", "companies"],
  ["diameters", "diameters"],
  ["editions", "firstSeenEditions"],
  ["tracers", "tracers"],
  ["attributes", "unknownIn"],
] as const

describe("an option's count", () => {
  it("is how many sections picking that option alone would show", () => {
    fc.assert(
      fc.property(arbitraryFiltered(), ([network, s]) => {
        const before = optionsOf(network, s)
        for (const [group, field] of GROUPS) {
          for (const option of before[group]) {
            const picked = optionsOf(network, { ...s, [field]: [option.name] })
            expect(picked.matching, `${group} ${option.name}`).toBe(
              option.count
            )
          }
        }
      })
    )
  })

  it("is never more than the list shows with the group's own filter off", () => {
    fc.assert(
      fc.property(arbitraryFiltered(), ([network, s]) => {
        const before = optionsOf(network, s)
        for (const [group, field] of GROUPS) {
          const open = optionsOf(network, { ...s, [field]: [] }).matching
          for (const option of before[group]) {
            expect(option.count, `${group} ${option.name}`).toBeLessThanOrEqual(
              open
            )
          }
        }
      })
    )
  })
})

describe("which groups show", () => {
  it("hides a group only when no option would narrow the list", () => {
    fc.assert(
      fc.property(arbitraryFiltered(), ([network, s]) => {
        const before = optionsOf(network, s)
        const groups = [
          ["companies", "companies", "companies"],
          ["diameters", "diameters", "diameters"],
          ["editions", "editions", "firstSeenEditions"],
          ["tracers", "tracers", "tracers"],
          ["unknownIn", "attributes", "unknownIn"],
        ] as const
        for (const [shows, group, field] of groups) {
          if (before.show[shows]) continue
          const open = optionsOf(network, { ...s, [field]: [] }).matching
          for (const option of before[group]) {
            expect(
              option.count === 0 || option.count === open,
              `${group} ${option.name}`
            ).toBe(true)
          }
        }
      })
    )
  })
})
