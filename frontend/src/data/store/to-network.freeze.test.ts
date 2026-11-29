import { describe, expect, it } from "vitest"

import { claimValues } from "@/data/schema"
import type { StoreClaim, StoreFeature } from "@/data/store/client"
import { toNetwork } from "@/test/full-network"
import { rowsFor } from "@/test/store-payloads"

/*
 * Temporary: freezes how claims are worded today, before the refactor of
 * studio#21 unit 1. Deleted once the new behaviour has its own tests.
 */

const map = (year: number) => ({
  id: `m-${year}`,
  role: "map_shows",
  locator: null,
  quote: null,
  source_id: `sheet-${year}`,
  source_kind: "map_sheet",
  source_title: `Invented map, ${year}`,
  as_of_edtf: String(year),
})

const text = (id: string) => ({
  id: `t-${id}`,
  role: "states",
  locator: "p. 3",
  quote: `"${id}"`,
  source_id: `doc-${id}`,
  source_kind: "issue",
  source_title: `Invented journal ${id}`,
  as_of_edtf: null,
})

const claim = (
  id: string,
  key: string,
  value: Partial<StoreClaim>,
  extra: Partial<StoreClaim> = {}
): StoreClaim => ({
  id,
  attribute_key: key,
  value_text: null,
  value_num: null,
  value_unit: null,
  value_geom: null,
  status: "accepted",
  created_at: "2026-11-10T10:00:00Z",
  citations: [text(id)],
  ...value,
  ...extra,
})

const routeClaim = claim(
  "r",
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

const S = "50000000-0000-4000-8000-000000000001"
const H = "50000000-0000-4000-8000-000000000002"

const features: StoreFeature[] = [
  {
    id: S,
    label: "Frozen",
    created_at: null,
    dates: null,
    links: [],
    claims: [
      routeClaim,
      claim(
        "d-old",
        "diameter",
        { value_num: 8, value_unit: "in" },
        { created_at: "2026-11-10T10:00:00Z", valid_edtf: "1931" }
      ),
      claim(
        "d-new",
        "diameter",
        { value_num: 10, value_unit: "in" },
        { created_at: "2026-11-11T10:00:00Z" }
      ),
      // Accepted and uncited: never a value.
      claim(
        "d-bare",
        "diameter",
        { value_num: 30, value_unit: "in" },
        { citations: [], created_at: "2026-11-12T10:00:00Z" }
      ),
      claim(
        "d-cand",
        "diameter",
        { value_num: 12, value_unit: "in" },
        { status: "candidate", citations: [text("c1"), text("c2")] }
      ),
      claim(
        "st",
        "status",
        { value_text: "operational" },
        { citations: [map(1931)] }
      ),
    ],
    inherited_claims: [
      claim(
        "h-d",
        "diameter",
        { value_num: 6, value_unit: "in" },
        { inherited_from: H, created_at: "2026-11-13T10:00:00Z" }
      ),
    ],
  },
]

const network = toNetwork("Frozen", rowsFor(features), features)
const section = network.sections[0]
const detail = (attribute: string) =>
  section.claims!.find((c) => c.attribute === attribute)!

describe("frozen: a section's claims as worded before studio#21", () => {
  it("joins every accepted value, own first then inherited, newest first", () => {
    expect(section.values.find((v) => v.attribute === "Diameter")).toEqual({
      attribute: "Diameter",
      value: "10 in; 8 in; 6 in",
      proposals: 1,
    })
  })

  it("folds them into one claim with every citation, own first", () => {
    const d = detail("Diameter")
    expect(d.value).toBe("10 in; 8 in; 6 in")
    expect(d.id).toBeUndefined()
    expect(d.valid).toBeUndefined()
    expect(d.citations.map((c) => c.id)).toEqual([
      "t-d-new",
      "t-d-old",
      "t-h-d",
    ])
    expect(d.citations[2].inheritedFrom).toBe(H)
  })

  it("keeps the first citation of a candidate only", () => {
    expect(detail("Diameter").proposals).toEqual([
      expect.objectContaining({
        id: "d-cand",
        value: "12 in",
        citation: expect.objectContaining({ id: "t-c1" }),
      }),
    ])
  })

  it("keeps one claim's id and period when one claim is behind the row", () => {
    const st = detail("Status")
    expect(st.id).toBe("st")
    expect(st.value).toBe("Shown by 1931")
  })

  it("leaves Build date Unknown and lists the rows in today's order", () => {
    expect(section.values.map((v) => [v.attribute, v.value])).toEqual([
      ["Diameter", "10 in; 8 in; 6 in"],
      ["Status", "Shown by 1931"],
      ["First seen", "1931 edition"],
      ["Last seen", null],
      ["Build date", null],
      ["Geometry", "Traced line"],
    ])
  })

  it("words the list and the detail the same", () => {
    expect(claimValues(section.claims!)).toEqual(section.values)
  })
})
