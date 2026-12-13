import { describe, expect, it } from "vitest"

import sample from "../../public/fixtures/sample.json"
import { ownDetail } from "./detail"
import { byDay, recordOf, timeline, UNDATED } from "./history"
import { parseNetwork } from "./schema"

/*
 * History's record on the invented sample: what the screen test does not
 * reach, a section whose sources are still being read or could not be.
 */

const network = parseNetwork(sample)
const now = new Date("2026-12-20T12:00:00Z")

/** The sample, with one section's claims taken away, as store's list has it. */
function withoutClaims(id: string) {
  return {
    ...network,
    sections: network.sections.map((s) => {
      if (s.id !== id) return s
      const rest = { ...s }
      delete rest.claims
      delete rest.links
      return rest
    }),
  }
}

describe("recordOf", () => {
  it("shows a section's values while its sources are read", () => {
    const items = recordOf(
      { kind: "section", id: "s-0140" },
      withoutClaims("s-0140"),
      ownDetail,
      () => "loading"
    )
    const diameter = items.find((i) => i.fact === "Diameter")
    expect(diameter).toMatchObject({ value: "12 in", reading: "loading" })
    expect(diameter?.citations).toBeUndefined()
    // Worked out from Status, never a claim of its own.
    expect(items.some((i) => i.fact === "Build date")).toBe(false)
  })

  it("says so when the sources could not be read", () => {
    const items = recordOf(
      { kind: "section", id: "s-0140" },
      withoutClaims("s-0140"),
      ownDetail,
      () => "failed"
    )
    expect(items.find((i) => i.fact === "Status")?.reading).toBe("failed")
  })

  it("has nothing of its own for a set", () => {
    expect(recordOf({ kind: "set", id: "all" }, network, ownDetail)).toEqual([])
  })
})

describe("byDay", () => {
  it("puts the lines with no date last, under Undated", () => {
    const items = timeline(
      [],
      recordOf({ kind: "section", id: "s-0142" }, network, ownDetail)
    )
    const days = byDay(items, now)
    expect(days.at(-1)?.day).toBe(UNDATED)
    expect(days.slice(0, -1).every((d) => d.day !== UNDATED)).toBe(true)
  })
})
