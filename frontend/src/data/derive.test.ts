import { describe, expect, it } from "vitest"

import { testNetwork } from "@/test/network"

import { entriesOf } from "./facts"

import { parseNetwork, withClaims } from "./schema"
import {
  NO_CRITERIA,
  applySectionEdits,
  citedClaims,
  editableAttributes,
  firstEdition,
  groupSelection,
  groupsLabel,
  sectionLabel,
  selectionSize,
  firstSeenGroupId,
  addedSpan,
  attributeNames,
  buildYear,
  buildYearSpan,
  companiesOf,
  companyCounts,
  editionRows,
  inScope,
  ownersBySection,
  pipelineClaims,
  summaryProgress,
  matchesCriteria,
  sectionMatches,
  geometryBounds,
  inView,
  matchesUnknownIn,
  unknownCounts,
  unknownAttributesOf,
  optionCounts,
  intersects,
  search,
  sectionStats,
  filterCounts,
  summarise,
  visiblePipelines,
  findWords,
} from "./derive"

const network = testNetwork()
const summaries = summarise(network, undefined, "pipelines")
const sectionGroups = editionRows(network)
const owners = ownersBySection(network)

describe("sectionStats", () => {
  it("counts a claim as cited only when it has a value", () => {
    // Owner and Operator rows are a section's too, read from its pipeline:
    // North line has owners and no operator. Build date is read from Status.
    expect(sectionStats(network.sections[0])).toEqual({
      total: 5,
      cited: 4,
      unknown: 1,
      proposals: 0,
    })
    expect(sectionStats(network.sections[1])).toEqual({
      total: 5,
      cited: 1,
      unknown: 4,
      proposals: 1,
    })
  })
})

describe("summarise", () => {
  it("lists pipelines in file order, then the proposed ones; nothing is left over here", () => {
    expect(summaries.map((s) => [s.id, s.kind])).toEqual([
      ["p-1", "pipeline"],
      ["p-2", "pipeline"],
      ["p-3", "proposed"],
    ])
    // A proposed pipeline holds the sections proposed for it, with the score.
    expect(summaries[2].sections.map((s) => s.id)).toEqual(["s-4"])
    expect(summaries[2].scores).toEqual([0.7, 0.7])
    // The row has its "Proposed" badge: the bare score, in words in full.
    expect(summaryProgress(summaries[2])).toBe("0.70")
    expect(summaryProgress(summaries[2], "long")).toBe("Score 0.70")
    // A pipeline says how far its work has come (plan 008, 4.2): sections done.
    expect(summaryProgress(summaries[0])).toBe("1/2 done")
    expect(summaryProgress(summaries[0], "long")).toBe("1 of 2 sections done")
    // No source names it: it goes by its code.
    expect(summaries[2].name).toBe("P-003")
    expect(summaries[2].pipeline?.name).toBeNull()
  })

  it("lists every section by edition, in a pipeline or not", () => {
    expect(
      sectionGroups.map((g) => [g.label, g.sections.map((s) => s.id)])
    ).toEqual([
      // s-5 is only on the 1931 map: there is no edition in force to hide it.
      ["1931 edition", ["s-1", "s-5"]],
      ["1937 edition", ["s-2", "s-3", "s-4"]],
    ])
    expect(sectionGroups[1]).toMatchObject({
      id: firstSeenGroupId("ed-1937"),
      code: null,
      kind: "first-seen",
      unassigned: true,
      pipeline: null,
    })
  })

  it("shows what the switch says: all, the placed or the unplaced", () => {
    const ids = (scope: Parameters<typeof inScope>[1]) =>
      network.sections.filter((s) => inScope(s, scope)).map((s) => s.id)
    expect(ids("all")).toEqual(["s-1", "s-2", "s-3", "s-4", "s-5"])
    expect(ids("pipelines")).toEqual(["s-1", "s-2", "s-3", "s-5"])
    // Proposed for a pipeline is not in one: s-4 is unplaced.
    expect(ids("unplaced")).toEqual(["s-4"])
  })

  it("lists the rows the switch asks for", () => {
    const rows = (scope: Parameters<typeof inScope>[1]) =>
      summarise(network, undefined, scope).map((r) => [r.kind, r.id])
    expect(rows("pipelines")).toEqual([
      ["pipeline", "p-1"],
      ["pipeline", "p-2"],
      ["proposed", "p-3"],
    ])
    expect(rows("unplaced")).toEqual([
      ["first-seen", firstSeenGroupId("ed-1937")],
    ])
    expect(rows("all")).toEqual([...rows("pipelines"), ...rows("unplaced")])
    // The unplaced rows hold only sections in no pipeline.
    expect(
      summarise(network, undefined, "all")
        .filter((r) => r.unassigned)
        .flatMap((r) => r.sections.map((x) => x.id))
    ).toEqual(["s-4"])
    // With no pipelines the Pipelines list is empty, never a stand-in row.
    expect(
      summarise(
        {
          ...network,
          pipelines: [],
          sections: network.sections.map((x) => ({
            ...x,
            pipelineId: null,
            proposedMemberships: [],
          })),
        },
        undefined,
        "pipelines"
      )
    ).toEqual([])
  })

  it("lists a pipeline's claims, one row per period, Unknown where none", () => {
    const [north, south] = network.pipelines
    expect(
      pipelineClaims(north).map((c) => [c.attribute, c.value, c.valid])
    ).toEqual([
      ["Name", null, undefined],
      ["Owner", "Alder Gas Co.", "../1931"],
      ["Owner", "Yew Fuel Co.", "1936/.."],
      ["Operator", null, undefined],
    ])
    expect(pipelineClaims(south).map((c) => c.value)).toEqual([
      null,
      null,
      null,
    ])
  })

  it("holds every section of a pipeline, whichever editions show it", () => {
    expect(summaries[1].sections.map((s) => s.id)).toEqual(["s-3", "s-5"])
  })

  it("adds up the claims of a pipeline", () => {
    expect(summaries[0].stats).toEqual({
      total: 10,
      cited: 5,
      unknown: 5,
      proposals: 1,
    })
    expect(summaries[0].bounds).toEqual([0, 10, 2, 11])
  })
})

describe("filters", () => {
  const two = { ...NO_CRITERIA, rule: ["Diameter", "Build date"] }

  it("counts sections by status, and the counts add up to All", () => {
    const counts = filterCounts(summaries, two)
    expect(counts).toEqual({
      all: 5,
      status: { "not-started": 3, "in-progress": 0, sufficient: 0, done: 2 },
      // A diameter proposed on one, a pipeline proposed for another.
      needsDecision: 2,
    })
    // The Sections list counts the same sections.
    expect(filterCounts(sectionGroups, two)).toEqual(counts)
    expect(Object.values(counts.status).reduce((a, b) => a + b)).toBe(
      counts.all
    )
  })

  it("keeps each count true to what choosing it would show", () => {
    // A status chosen does not change the status counts, only the mark's.
    const done = filterCounts(summaries, { ...two, status: "done" })
    expect(done.status["not-started"]).toBe(3)
    expect(done.needsDecision).toBe(0)
    // The mark narrows the status counts to sections with a proposal.
    const waiting = filterCounts(summaries, { ...two, needsDecision: true })
    expect(waiting.all).toBe(2)
    expect(waiting.status["not-started"]).toBe(2)
  })

  it("keeps a pipeline when any of its sections has the status", () => {
    const ids = (filters: Parameters<typeof visiblePipelines>[1]) =>
      visiblePipelines(summaries, filters).map((s) => s.id)
    // North and South line each have one done section and one not started:
    // they stay for both.
    expect(ids({ ...two, status: "done", view: null })).toEqual(["p-1", "p-2"])
    expect(ids({ ...two, status: "not-started", view: null })).toEqual([
      "p-1",
      "p-2",
      "p-3",
    ])
    expect(ids({ ...two, needsDecision: true, view: null })).toEqual([
      "p-1",
      "p-3",
    ])
    expect(
      ids({ ...two, status: "done", needsDecision: true, view: null })
    ).toEqual([])
  })

  it("counts only the sections in view of a group by first seen", () => {
    // The 1937 group spans the map; North line's two sections are in view.
    const north: [number, number, number, number] = [-1, 9, 3, 12]
    expect(filterCounts(sectionGroups, NO_CRITERIA, north).all).toBe(2)
    // A pipeline in view counts whole, as it always has.
    expect(filterCounts(summaries, NO_CRITERIA, north).all).toBe(2)
  })

  it("narrows by the map view", () => {
    const ids = (filters: Parameters<typeof visiblePipelines>[1]) =>
      visiblePipelines(summaries, filters).map((s) => s.id)
    expect(ids({ view: [-1, 9, 3, 12] })).toEqual(["p-1"])
    expect(ids({ view: [100, 0, 101, 1] })).toEqual([])
  })

  it("narrows to pipelines with an Unknown value for a chosen attribute", () => {
    const names = attributeNames(summaries)
    expect(names.length).toBeGreaterThan(0)
    expect(matchesUnknownIn(summaries[0], [])).toBe(true)
    for (const name of names) {
      const expected = summaries
        .filter((s) =>
          s.sections.some((sec) =>
            sec.values.some((c) => c.attribute === name && c.value === null)
          )
        )
        .map((s) => s.id)
      expect(
        visiblePipelines(summaries, {
          view: null,
          unknownIn: [name],
        }).map((s) => s.id)
      ).toEqual(expected)
    }
  })

  it("counts the sections with an attribute Unknown, not the rows", () => {
    // Diameter is Unknown on one section of North line, on the loose one and
    // on South line's old route.
    expect(unknownCounts(summaries).get("Diameter")).toBe(3)
    // Owner and Operator are a section's rows too, so they can be Unknown.
    expect(attributeNames(summaries)).toContain("Owner")
    expect(unknownCounts(summaries).get("Operator")).toBeGreaterThan(0)
    for (const [name, count] of unknownCounts(summaries)) {
      expect(
        filterCounts(summaries, { ...NO_CRITERIA, unknownIn: [name] }).all
      ).toBe(count)
    }
  })

  it("counts Unknown in with the other filters in force", () => {
    const counts = (criteria: typeof NO_CRITERIA) =>
      new Map(
        optionCounts(summaries, criteria, "unknownIn", unknownAttributesOf).map(
          (o) => [o.name, o.count]
        )
      )
    // With no other filter it is the plain count.
    expect(counts(NO_CRITERIA).get("Diameter")).toBe(3)
    // Another filter narrows it to what choosing Diameter would show.
    const narrowed = (["not-started", "in-progress"] as const).map((status) => {
      const shown = filterCounts(summaries, {
        ...NO_CRITERIA,
        unknownIn: ["Diameter"],
      }).status[status]
      expect(counts({ ...NO_CRITERIA, status }).get("Diameter") ?? 0).toBe(
        shown
      )
      return shown
    })
    // The test network makes at least one of them narrower than the whole.
    expect(narrowed.some((n) => n < 3)).toBe(true)
  })

  it("narrows by company and by build year, on the same section", () => {
    const owned = { ...NO_CRITERIA, owners }
    const companies = companyCounts(summaries, owners)
    // The company is the pipeline's owner; both of North line's count, for
    // both of its sections. South line's owner is Unknown: it has none.
    expect(companies).toEqual([
      { name: "Alder Gas Co.", count: 2 },
      { name: "Yew Fuel Co.", count: 2 },
    ])
    for (const { name, count } of companies) {
      const kept = visiblePipelines(summaries, {
        view: null,
        owners,
        companies: [name],
      })
      expect(kept.map((s) => s.id)).toEqual(["p-1"])
      // The number beside a company is sections, as every number is.
      expect(filterCounts(summaries, { ...owned, companies: [name] }).all).toBe(
        count
      )
    }
    // A section in no pipeline has no company, whatever is proposed for it.
    expect(companiesOf(network.sections[3], owners)).toEqual([])
    // Without the pipelines' owners no section has a company.
    expect(
      sectionMatches(network.sections[0], {
        ...NO_CRITERIA,
        companies: ["Alder Gas Co."],
      })
    ).toBe(false)

    const section = network.sections[0]
    const none = { ...owned, companies: ["No such company"] }
    expect(sectionMatches(section, none)).toBe(false)
    // An Unknown build date is in no range.
    const unknownBuilt = network.sections.find((s) => buildYear(s) === null)
    if (unknownBuilt) {
      expect(
        sectionMatches(unknownBuilt, { ...NO_CRITERIA, builtFrom: 1000 })
      ).toBe(false)
    }
    const span = buildYearSpan(summaries)
    if (span) {
      const inside = { ...NO_CRITERIA, builtFrom: span[0], builtTo: span[1] }
      const after = { ...NO_CRITERIA, builtFrom: span[1] + 1 }
      expect(summaries.some((s) => matchesCriteria(s, inside))).toBe(true)
      expect(summaries.some((s) => matchesCriteria(s, after))).toBe(false)
    }
  })

  it("narrows by the day a record was added; no day means in no range", () => {
    const dated = network.sections.find((s) => s.addedAt === "2026-10-05")!
    const undated = network.sections.find((s) => !s.addedAt)!
    const on = (from: string | null, to: string | null) => ({
      ...NO_CRITERIA,
      addedFrom: from,
      addedTo: to,
    })
    expect(sectionMatches(dated, on("2026-10-05", "2026-10-05"))).toBe(true)
    expect(sectionMatches(dated, on("2026-10-06", null))).toBe(false)
    expect(sectionMatches(dated, on(null, "2026-10-04"))).toBe(false)
    expect(sectionMatches(undated, on("2000-01-01", null))).toBe(false)
    expect(addedSpan(summaries)).toEqual(["2026-10-05", "2026-10-05"])
  })

  it("treats a missing view as everything in view", () => {
    expect(inView(summaries[0], null)).toBe(true)
  })

  it("knows when two boxes touch", () => {
    expect(intersects([0, 0, 1, 1], [1, 1, 2, 2])).toBe(true)
    expect(intersects([0, 0, 1, 1], [1.1, 0, 2, 1])).toBe(false)
    expect(geometryBounds(network.sections[1].geometry)).toEqual([1, 10, 2, 11])
  })
})

describe("search", () => {
  it("returns nothing for an empty query", () => {
    expect(search(summaries, "   ")).toEqual([])
  })

  it("matches a pipeline by name or code, ignoring case", () => {
    const hits = search(summaries, "north")
    expect(hits).toHaveLength(1)
    expect(hits[0].matches[0]).toEqual({ kind: "pipeline", sections: 2 })
    expect(search(summaries, "p-002")[0].summary.id).toBe("p-2")
  })

  it("names the one section that matched and can open it", () => {
    const [hit] = search(summaries, "cedar")
    expect(hit.matches).toEqual([
      {
        kind: "section",
        sectionId: "s-2",
        name: "Birch to Cedar",
        code: "S-0002",
      },
    ])
    expect(hit.firstSectionId).toBe("s-2")
  })

  it("counts sections when several match", () => {
    const [hit] = search(summaries, "birch")
    expect(hit.matches).toEqual([{ kind: "sections", count: 2 }])
  })

  it("finds a pipeline by what is claimed about it, such as its owner", () => {
    const hits = search(summaries, "alder gas")
    expect(hits.map((h) => h.summary.id)).toEqual(["p-1"])
    expect(hits[0].matches[0]).toEqual({ kind: "pipeline", sections: 2 })
  })

  it("matches cited values and says how many sections carry them", () => {
    const hits = search(summaries, "6 in")
    expect(hits.map((h) => h.summary.id)).toEqual(["p-2"])
    expect(hits[0].matches).toEqual([
      { kind: "claim", attribute: "Diameter", value: "6 in", sections: 1 },
    ])
  })

  it("lists every section that matched, with the claim when it was a value", () => {
    const [hit] = search(summaries, "cedar")
    expect(hit.sections.map((s) => s.reason)).toEqual([null])
    const [byValue] = search(summaries, "6 in")
    expect(byValue.sections).toHaveLength(1)
    expect(byValue.sections[0].reason).toBe("Diameter: 6 in")
  })

  it("finds sections with Unknown claims for the word unknown", () => {
    const hits = search(summaries, "unknown")
    expect(hits.length).toBeGreaterThan(0)
    for (const hit of hits) {
      expect(hit.matches[0].kind).toBe("unknown")
      expect(hit.sections.every((s) => s.reason?.endsWith(": Unknown"))).toBe(
        true
      )
    }
    const diameter = search(summaries, "unknown diameter")
    expect(diameter.length).toBeGreaterThan(0)
    expect(
      diameter.every((hit) =>
        hit.sections.every((s) => s.reason?.includes("Diameter"))
      )
    ).toBe(true)
    expect(search(summaries, "unknown zzz")).toEqual([])
  })
})

describe("sections in no pipeline", () => {
  // The same sections, in data that has no pipelines yet.
  const loose = parseNetwork({
    ...JSON.parse(JSON.stringify(network)),
    pipelines: [],
    sections: network.sections.map((s) => ({
      ...s,
      pipelineId: null,
      proposedMemberships: [],
      name: s.id === "s-4" ? null : s.name,
    })),
  })

  it("finds the edition a section is first seen on", () => {
    expect(firstEdition(network, network.sections[0])?.id).toBe("ed-1931")
    expect(firstEdition(network, network.sections[1])?.id).toBe("ed-1937")
  })

  const looseGroups = () => editionRows(loose)

  it("lists them by edition, and no pipeline at all", () => {
    expect(summarise(loose, undefined, "pipelines")).toEqual([])
    expect(summarise(loose).map((g) => [g.kind, g.sections.length])).toEqual([
      ["first-seen", 2],
      ["first-seen", 3],
    ])
    expect(summarise(loose, undefined, "unplaced")).toEqual(summarise(loose))
    expect(summarise(loose)[0].unassigned).toBe(true)
  })

  it("lists each edition with the sections it is the first to show", () => {
    const groups = looseGroups()
    expect(groups.map((g) => [g.name, g.sections.map((s) => s.id)])).toEqual([
      ["First seen in the 1931 edition", ["s-1", "s-5"]],
      ["First seen in the 1937 edition", ["s-2", "s-3", "s-4"]],
    ])
    expect(groups.every((g) => g.unassigned)).toBe(true)
    expect(groups.map((g) => g.firstSeen?.year)).toEqual([1931, 1937])
  })

  it("words a selection without pipelines when it has none", () => {
    const groups = groupSelection(looseGroups(), new Set(["s-1", "s-2"]))
    expect(selectionSize(groups)).toBe("2 sections")
    expect(groupsLabel(groups.map((g) => g.summary))).toBe("2 groups")
  })

  it("calls an unnamed section by its code, and finds it by it", () => {
    const unnamed = loose.sections.find((s) => s.id === "s-4")!
    expect(sectionLabel(unnamed)).toBe("S-0004")
    const hits = search(looseGroups(), "s-0004")
    expect(hits[0].sections).toEqual([
      { sectionId: "s-4", name: "S-0004", code: null, reason: null },
    ])
  })
})

describe("citedClaims", () => {
  it("keeps only the claims that carry a citation, in claim order", () => {
    const [section] = testNetwork().sections
    const withUncited = {
      ...section,
      claims: [
        {
          attribute: "Diameter",
          value: "12 in",
          citations: [{ source: "A map" }],
          proposals: [],
        },
        { attribute: "Owner", value: null, citations: [], proposals: [] },
        {
          attribute: "Build date",
          value: "1930",
          citations: [{ source: "A map" }],
          proposals: [],
        },
      ],
    }
    expect(citedClaims(withUncited.claims).map((c) => c.attribute)).toEqual([
      "Diameter",
      "Build date",
    ])
  })
})

describe("editableAttributes", () => {
  it("lists a section's own claim attributes, in the order they first appear", () => {
    const [s1] = testNetwork().sections
    expect(editableAttributes([s1])).toEqual([
      "Diameter",
      "Status",
      "Build date",
    ])
  })

  it("never offers Name, Owner or Operator: the pipeline's, not the section's", () => {
    const [s1] = testNetwork().sections
    const withPipelineFields = withClaims(s1, [
      { attribute: "Name", value: "North", citations: [], proposals: [] },
      { attribute: "Owner", value: "A", citations: [], proposals: [] },
      { attribute: "Operator", value: "B", citations: [], proposals: [] },
      ...s1.claims!,
    ])
    expect(editableAttributes([withPipelineFields])).toEqual([
      "Diameter",
      "Status",
      "Build date",
    ])
  })

  it("merges several sections' attributes without repeating one", () => {
    const [s1, , s3] = testNetwork().sections
    expect(editableAttributes([s1, s3])).toEqual([
      "Diameter",
      "Status",
      "Build date",
    ])
  })
})

describe("applySectionEdits", () => {
  it("replaces the named sections' claim with a fresh one, citing the note", () => {
    const network = testNetwork()
    const next = applySectionEdits(
      network,
      ["s-1"],
      [{ attribute: "Diameter", value: "14 in" }],
      "Checked against the 1937 sheet"
    )
    const claim = next.sections
      .find((s) => s.id === "s-1")!
      .claims!.find((c) => c.attribute === "Diameter")!
    expect(claim.value).toBe("14 in")
    expect(claim.citations).toEqual([
      { source: "Studio edit", quote: "Checked against the 1937 sheet" },
    ])
    expect(claim.madeAt).toBe(new Date().toISOString().slice(0, 10))
    // Only the named section changed.
    expect(
      next.sections
        .find((s) => s.id === "s-3")!
        .claims!.find((c) => c.attribute === "Diameter")!.value
    ).toBe("6 in")
  })

  it("clears a claim to Unknown, with no citation, when the edit's value is null", () => {
    const next = applySectionEdits(
      testNetwork(),
      ["s-1"],
      [{ attribute: "Diameter", value: null }],
      ""
    )
    const claim = next.sections
      .find((s) => s.id === "s-1")!
      .claims!.find((c) => c.attribute === "Diameter")!
    expect(claim.value).toBeNull()
    expect(claim.citations).toEqual([])
  })

  it("adds a claim for an attribute the section had none of yet", () => {
    const next = applySectionEdits(
      testNetwork(),
      ["s-1"],
      [{ attribute: "Status", value: "Done" }],
      ""
    )
    const claim = next.sections
      .find((s) => s.id === "s-1")!
      .claims!.find((c) => c.attribute === "Status")!
    expect(claim.value).toBe("Done")
  })

  it("applies the same edit to every named section", () => {
    const next = applySectionEdits(
      testNetwork(),
      ["s-1", "s-3"],
      [{ attribute: "Diameter", value: "10 in" }],
      ""
    )
    expect(
      next.sections
        .filter((s) => ["s-1", "s-3"].includes(s.id))
        .map((s) => s.claims!.find((c) => c.attribute === "Diameter")!.value)
    ).toEqual(["10 in", "10 in"])
  })
})

describe("a Build date typed on the sample", () => {
  it("is saved as status operational from the year, and its row reads In service by", () => {
    const network = testNetwork()
    const birch = network.sections[1]
    const next = applySectionEdits(
      network,
      [birch.id],
      [{ attribute: "Build date", value: "1941" }],
      ""
    )
    const values = next.sections[1].values
    expect(values.find((v) => v.attribute === "Status")?.value).toBe(
      "operational"
    )
    expect(values.find((v) => v.attribute === "Build date")?.value).toBe(
      "In service by 1941"
    )
  })
})

describe("an edit of one section's only value on the sample", () => {
  it("keeps the value it replaced, for the fact window", () => {
    const network = testNetwork()
    const [alder] = network.sections
    const once = applySectionEdits(
      network,
      [alder.id],
      [{ attribute: "Diameter", value: "14 in" }],
      ""
    )
    const twice = applySectionEdits(
      once,
      [alder.id],
      [{ attribute: "Diameter", value: "16 in" }],
      ""
    )
    const diameter = twice.sections[0].claims!.find(
      (c) => c.attribute === "Diameter"
    )!
    expect(diameter.value).toBe("16 in")
    expect(entriesOf(diameter)[0].replaced).toEqual(["12 in", "14 in"])
    // The row carries no mark: one value holds.
    expect(
      twice.sections[0].values.find((v) => v.attribute === "Diameter")?.notice
    ).toBeUndefined()
  })

  it("adds, replacing nothing, when several sections are edited at once", () => {
    const network = testNetwork()
    const next = applySectionEdits(
      network,
      ["s-1", "s-3"],
      [{ attribute: "Diameter", value: "14 in" }],
      ""
    )
    const diameter = next.sections[0].claims!.find(
      (c) => c.attribute === "Diameter"
    )!
    expect(diameter.replaced).toBeUndefined()
  })
})

describe("findWords", () => {
  it("says what an empty search box finds, with a or an", () => {
    expect(findWords("edition")).toBe("Find an edition…")
    expect(findWords("company")).toBe("Find a company…")
    expect(findWords("section or pipeline")).toBe("Find a section or pipeline…")
  })
})
