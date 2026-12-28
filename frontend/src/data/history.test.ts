import { describe, expect, it } from "vitest"

import sample from "../../public/fixtures/sample.json"
import { applyChange } from "./changes"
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

/** The sample, with p-012's Name entry changed. */
function withNameEntry(change: Record<string, string | undefined>) {
  return {
    ...network,
    pipelines: network.pipelines.map((p) =>
      p.id !== "p-012"
        ? p
        : {
            ...p,
            claims: p.claims.map((c) =>
              c.attribute !== "Name" || !c.entries
                ? c
                : {
                    ...c,
                    entries: c.entries.map((e) => {
                      const next: Record<string, unknown> = { ...e, ...change }
                      for (const k of Object.keys(change))
                        if (change[k] === undefined) delete next[k]
                      return next as typeof e
                    }),
                  }
            ),
          }
    ),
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

  it("dates an accepted find by its accept, with the time store keeps", () => {
    const name = (acceptedAt: string | undefined) =>
      recordOf(
        { kind: "pipeline", id: "p-012" },
        withNameEntry({ acceptedAt }),
        ownDetail
      ).find((i) => i.fact === "Name")
    expect(name("2026-11-22T21:02:00Z")).toMatchObject({
      verb: "accepted",
      who: "Reviewer One",
      kind: "accepted",
      timed: true,
      at: new Date("2026-11-22T21:02:00Z"),
      found: "Found by the Agent, 20 Nov 2026",
    })
    // An accept with only its day: that day, no time.
    expect(name("2026-11-22")).toMatchObject({
      timed: false,
      at: new Date(2026, 10, 22),
    })
    // No time of the accept at all: the day the claim was made.
    expect(name(undefined)).toMatchObject({
      verb: "accepted",
      at: new Date(2026, 10, 20),
    })
  })

  it("says a find no person reviewed was found, on the day it was made", () => {
    const item = recordOf(
      { kind: "pipeline", id: "p-012" },
      withNameEntry({ acceptedBy: undefined, acceptedAt: undefined }),
      ownDetail
    ).find((i) => i.fact === "Name")
    expect(item).toMatchObject({
      verb: "found",
      who: "The Agent",
      kind: "agent",
    })
    expect(item?.found).toBeUndefined()
  })

  it("has nothing of its own for a set", () => {
    expect(recordOf({ kind: "set", id: "all" }, network, ownDetail)).toEqual([])
  })
})

describe("a line a person moved", () => {
  const traced = (details: Parameters<typeof recordOf>[2]) => {
    const [section] = network.sections
    const edited = {
      ...section,
      addedAt: "2026-11-13",
      tracedBy: { id: "editor", name: "An Editor" },
    }
    return recordOf(
      { kind: "section", id: section.id },
      { ...network, sections: [edited] },
      details
    ).find((item) => item.verb === "traced")
  }

  it("is still said to be traced by who traced it first", () => {
    const by = (firstTracer: string | null) =>
      traced((s) => ({ ...ownDetail(s)!, firstTracer }))
    expect(by("A. Tracer")?.who).toBe("A. Tracer")
    expect(by(null)).toBeDefined()
    expect(by(null)?.who).toBeUndefined()
  })

  it("names no tracer until its claims are read", () => {
    expect(traced(() => null)).toBeDefined()
    expect(traced(() => null)?.who).toBeUndefined()
  })

  it("is one entry: who, the new line, and the one it replaced to draw", () => {
    const [section] = network.sections
    const geometry = {
      type: "LineString" as const,
      coordinates: [
        [-100, 31],
        [-99, 32],
      ] as [number, number][],
    }
    const moved = applyChange(
      network,
      { kind: "move-lines", moved: [{ sectionId: section.id, geometry }] },
      "k"
    )
    const was = section.claims!.find((c) => c.attribute === "Geometry")!
    const entries = recordOf(
      { kind: "section", id: section.id },
      moved,
      ownDetail
    ).filter((item) => item.fact === "Geometry")
    expect(entries).toHaveLength(1)
    expect(entries[0]).toMatchObject({
      who: "You",
      verb: "set",
      value: "2 points, traced",
      replaced: [was.value],
      replacedLine: section.geometry,
    })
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
