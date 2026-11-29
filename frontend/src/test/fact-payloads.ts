import type { Network } from "@/data/schema"
import type { StoreClaim, StoreFeature } from "@/data/store/client"

import { toNetwork } from "./full-network"
import { rowsFor } from "./store-payloads"

/*
 * Invented store answers for a section's facts: several claims of one fact,
 * who found and accepted them, a correction, a proposal with two sources and
 * an accepted claim with none. Nothing here is a real line, source or person.
 */

export const map = (year: number) => ({
  id: `map-${year}`,
  role: "map_shows",
  locator: null,
  quote: null,
  source_id: `sheet-${year}`,
  source_kind: "map_sheet",
  source_title: `Invented trunk map, ${year}`,
  as_of_edtf: String(year),
})

export const page = (id: string, title = `Invented Gas Journal ${id}`) => ({
  id: `page-${id}`,
  role: "states",
  locator: "p. 7",
  quote: `"${id}"`,
  source_id: `journal-${id}`,
  source_kind: "issue",
  source_title: title,
  as_of_edtf: null,
})

/** Who made a claim: a tool, or a person. */
export const CITE = { asserted_by_name: "cite", asserted_by_kind: "agent" }
export const PERSON = {
  asserted_by_name: "Sample Person",
  asserted_by_kind: "person",
}

export const accepted = (on: string) => ({
  verdict: "accept",
  reviewer_name: "Sample Person",
  created_at: `${on}T09:00:00Z`,
})

export function factClaim(
  id: string,
  key: string,
  value: Partial<StoreClaim>,
  extra: Partial<StoreClaim> = {}
): StoreClaim {
  return {
    id,
    attribute_key: key,
    value_text: null,
    value_num: null,
    value_unit: null,
    value_geom: null,
    status: "accepted",
    created_at: "2026-11-24T10:00:00Z",
    citations: [page(id)],
    ...value,
    ...extra,
  }
}

export const routeClaim = (id = "route") =>
  factClaim(
    id,
    "route",
    {
      value_geom: {
        type: "LineString",
        coordinates: [
          [0, 0],
          [1, 1],
        ],
      },
    },
    { citations: [map(1931)] }
  )

export const SECTION = "60000000-0000-4000-8000-000000000001"

/** Ash to Oak: two diameters that overlap in years, a proposal, an uncited one. */
export function factFeatures(): StoreFeature[] {
  return [
    {
      id: SECTION,
      label: "Ash to Oak",
      created_at: null,
      dates: null,
      links: [],
      inherited_claims: [],
      claims: [
        routeClaim(),
        factClaim(
          "d-cite",
          "diameter",
          { value_num: 10, value_unit: "in" },
          {
            ...CITE,
            valid_edtf: "1929/1935",
            created_at: "2026-11-24T10:00:00Z",
            reviews: [accepted("2026-11-25")],
          }
        ),
        factClaim(
          "d-hand",
          "diameter",
          { value_num: 8, value_unit: "in" },
          {
            ...PERSON,
            valid_edtf: "1932/1940",
            created_at: "2026-11-26T10:00:00Z",
            citations: [map(1937)],
          }
        ),
        factClaim(
          "d-bare",
          "diameter",
          { value_num: 30, value_unit: "in" },
          { citations: [] }
        ),
        factClaim(
          "d-proposed",
          "diameter",
          { value_num: 16, value_unit: "in" },
          {
            ...CITE,
            status: "candidate",
            citations: [
              page("p1", "First journal"),
              page("p2", "Second journal"),
            ],
          }
        ),
        factClaim(
          "st",
          "status",
          { value_text: "operational" },
          { citations: [map(1931)] }
        ),
      ],
    },
  ]
}

export function factNetwork(features = factFeatures()): Network {
  return toNetwork("Fact test network", rowsFor(features), features)
}
