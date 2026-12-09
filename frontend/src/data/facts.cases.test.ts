import { describe, expect, it } from "vitest"

import cases from "../../../agent/contract/fact-cases.json"
import { contradiction, latest, allowsSeveral } from "./facts"

/*
 * What a row holds now from its accepted claims: the cases the Agent is
 * tested on too (`agent/contract/fact-cases.json`, invented), so a rule the
 * Agent runs on a value finds what the row on the screen shows.
 */
describe("what a row holds now, as the Agent reads it too", () => {
  it.each(cases.cases)("$name", ({ key, claims, holds, disagree }) => {
    const ordered = latest(claims)
    const now = allowsSeveral(key) ? ordered : ordered.slice(0, 1)

    expect(now.map((c) => c.value)).toEqual(holds)
    expect(contradiction(key, claims) !== null).toBe(disagree)
  })
})
