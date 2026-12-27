import { describe, expect, it } from "vitest"

import { wordsOf } from "@/data/network-words"
import { parseNetwork } from "@/data/schema"

import sample from "../../../../public/fixtures/sample.json"
import type { ColumnContext } from "../table/columns"
import { filterFacts } from "../table/filter-facts"
import { groupChoices } from "../table/group-keys"

const NETWORKS = ["gas", "electric", "road"]

const factsOf = (network: string) =>
  filterFacts(wordsOf({ network }), "mi").map((f) =>
    [
      f.key,
      f.label,
      f.type,
      f.plural,
      f.none ?? "",
      f.unit ?? "",
      f.perUnit ?? "",
    ].join(" | ")
  )

const groupsOf = (network: string) => {
  const parsed = parseNetwork(sample)
  const ctx: ColumnContext = {
    network: parsed,
    words: wordsOf({ network }),
    editionYears: new Map(parsed.editions.map((e) => [e.id, e.year])),
    statesOf: { get: () => undefined },
  }
  return groupChoices(parsed.sections, ctx).map((g) =>
    [g.key, g.label, g.groups].join(" | ")
  )
}

describe("what the filter and the Group menu offer, before the table's columns come from the data", () => {
  it.each(NETWORKS)(
    "offers the same facts to a filter row on %s",
    (network) => {
      expect(factsOf(network)).toMatchSnapshot()
    }
  )

  it.each(NETWORKS)(
    "offers the same facts to the Group menu on %s",
    (network) => {
      expect(groupsOf(network)).toMatchSnapshot()
    }
  )
})
