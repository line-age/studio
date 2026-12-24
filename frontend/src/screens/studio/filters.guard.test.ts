import { expect, it } from "vitest"

import { FILTER_KEYS, FILTERS } from "./filters"

/*
 * A filter is one entry in FILTERS, keyed from FILTER_KEYS (this directory's AGENTS.md,
 * "Adding a filter"). The key list and the entries agree, once each and in the
 * same order, which is the order of the chips.
 */
it("has one entry per filter key, in the order of the keys", () => {
  expect(FILTERS.map((filter) => filter.key)).toEqual([...FILTER_KEYS])
})
