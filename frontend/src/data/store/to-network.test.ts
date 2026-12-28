import { shortId } from "../short-id"
import { describe, expect, it } from "vitest"

import { editionRows, summarise } from "@/data/derive"
import {
  ID_A,
  ID_B,
  ID_C,
  ID_X,
  ID_Y,
  ID_Z,
  LINE_1,
  LINE_2,
  storeFeatures,
  storeLines,
  storeMemberships,
  storeLinks,
  storeRemovals,
  rowsFor,
  storeRows,
} from "@/test/store-payloads"

import { claimValues } from "@/data/schema"

import { StoreError } from "./client"
import { factClaim, factFeatures, factNetwork, map } from "@/test/fact-payloads"
import { toNetwork } from "@/test/full-network"

import { attributeStoreKey, toDetail, toSummary } from "./to-network"

const network = toNetwork("Gas network", storeRows(), storeFeatures(), {
  links: storeLinks(),
  removals: storeRemovals(),
})
const section = (id: string) => network.sections.find((s) => s.id === id)!
const claim = (id: string, attribute: string) =>
  section(id).claims!.find((c) => c.attribute === attribute)!

describe("toNetwork", () => {
  it("makes one edition per year of the map sheets cited, oldest first", () => {
    expect(network.editions.map((e) => e.label)).toEqual([
      "1931 edition",
      "1937 edition",
    ])
  })

  it("makes two sheets of the same year one edition", () => {
    // One feature's map citations now name a second sheet of their year.
    const features = storeFeatures()
    for (const claim of features[0].claims) {
      for (const c of claim.citations) {
        if (c.source_kind === "map_sheet") c.source_id = "another-sheet"
      }
    }
    const twice = toNetwork("Gas network", storeRows(), features)
    expect(JSON.stringify(features)).toContain("another-sheet")
    expect(twice.editions.map((e) => e.label)).toEqual([
      "1931 edition",
      "1937 edition",
    ])
    expect(twice.sections.map((s) => s.editionIds)).toEqual(
      network.sections.map((s) => s.editionIds)
    )
  })

  it("has no pipelines while store has none", () => {
    expect(network.pipelines).toEqual([])
    expect(network.sections.every((s) => s.pipelineId === null)).toBe(true)
  })

  it("makes one section per feature, whatever rows store draws it as", () => {
    expect(network.sections.map((s) => s.id)).toEqual([ID_A, ID_B, ID_C])
  })

  it("puts a section in its first edition and every later one", () => {
    expect(section(ID_A).editionIds).toHaveLength(2)
    expect(section(ID_B).editionIds).toEqual([network.editions[1].id])
  })

  it("ends a section only on a confirmed end", () => {
    expect(section(ID_C).editionIds).toEqual([network.editions[0].id])
    // A is only proposed to end: it is still in every edition.
    expect(section(ID_A).editionIds).toHaveLength(network.editions.length)
  })

  it("keeps what a source does for a claim, and a map's date", () => {
    const [shows] = claim(ID_A, "Geometry").citations
    expect(shows).toMatchObject({
      id: "cit-1931",
      role: "map_shows",
      asOf: "1931-06",
    })
    expect(claim(ID_B, "Diameter").citations[0].role).toBe("states")
  })

  it("keeps a trace file apart from a place in the source", () => {
    const [shows] = claim(ID_A, "Geometry").citations
    expect(shows.file).toBe("traced in test/1931")
    expect(shows.locator).toBeUndefined()
    // A text's place stays the place.
    const [states] = claim(ID_B, "Diameter").citations
    expect(states.locator).toBe("traced in test/1937")
    expect(states.file).toBeUndefined()
  })

  it("keeps a source's identifier, and a confidence only where one was given", () => {
    const [shows] = claim(ID_A, "Geometry").citations
    expect(shows.identifier).toBe("invented-scan-1931.tif")
    expect(shows.confidence).toBeUndefined()
    expect(claim(ID_B, "Diameter").citations[0].confidence).toBe(0.8)
  })

  it("keeps a source's own address and an archived copy's, where either was given", () => {
    const features = storeFeatures()
    const b = features.find((f) => f.id === ID_B)!
    const diameter = b.claims.find(
      (c) => c.attribute_key === "diameter" && c.status === "accepted"
    )!
    diameter.citations[0].url = "https://example.invalid/source"
    diameter.citations[0].archive_url = "https://web.archive.invalid/snap"
    const withUrls = toNetwork("Gas network", storeRows(), features)
    const sectionB = withUrls.sections.find((s) => s.id === ID_B)!
    const diameterClaim = sectionB.claims!.find(
      (c) => c.attribute === "Diameter"
    )!
    expect(diameterClaim.citations[0].url).toBe(
      "https://example.invalid/source"
    )
    expect(diameterClaim.citations[0].archiveUrl).toBe(
      "https://web.archive.invalid/snap"
    )
    // A citation without either leaves both undefined.
    expect(claim(ID_A, "Geometry").citations[0].url).toBeUndefined()
    expect(claim(ID_A, "Geometry").citations[0].archiveUrl).toBeUndefined()
  })

  it("keeps a source's id and kind, for grouping citations by source", () => {
    const [shows] = claim(ID_A, "Geometry").citations
    expect(shows.sourceId).toBe("sheet-1931")
    expect(shows.sourceKind).toBe("map_sheet")
  })

  it("keeps the day a claim was made, and none for what Studio works out", () => {
    expect(claim(ID_A, "Geometry").madeAt).toBe("2026-11-12")
    expect(claim(ID_B, "Diameter").madeAt).toBe("2026-11-12")
    expect(claim(ID_A, "First seen").madeAt).toBeUndefined()
    expect(claim(ID_A, "Build date").madeAt).toBeUndefined()
  })

  it("keeps a claim's id and the period it holds for", () => {
    expect(claim(ID_A, "Geometry").valid).toBe("../1931-06")
    expect(claim(ID_A, "Geometry").id).toMatch(/^route-1931/)
    expect(claim(ID_A, "First seen").id).toBeUndefined()
  })

  it("words a status a map supports as shown by the map's date", () => {
    expect(claim(ID_A, "Status").value).toBe("Shown by June 1931")
    expect(JSON.stringify(network)).not.toMatch(/operational/i)
  })

  it("keeps a status a text states as the text gives it", () => {
    const features = storeFeatures()
    const status = features[0].claims.find((c) => c.attribute_key === "status")!
    status.citations = [{ ...status.citations[0], role: "states" }]
    const out = toNetwork("Gas network", storeRows(), features)
    const stated = out.sections[0].claims!.find((c) => c.attribute === "Status")
    expect(stated?.value).toBe("operational")
  })

  it("shows a proposed same_as link as a proposed end, Last seen Unknown", () => {
    expect(claim(ID_A, "Last seen").value).toBeNull()
    expect(section(ID_A).proposedEnds).toEqual([
      expect.objectContaining({
        id: "link-end",
        kind: "end",
        otherSectionId: ID_X,
        score: 0.986,
        proposer: "stitch",
      }),
    ])
    const roles = section(ID_A).proposedEnds[0].citations.map((c) => c.role)
    expect(roles).toEqual(["map_shows", "map_omits"])
  })

  it("shows a proposed overlaps link as a proposed cut", () => {
    expect(section(ID_B).proposedEnds).toEqual([
      expect.objectContaining({ id: "link-cut", kind: "cut", score: 0.75 }),
    ])
    expect(section(ID_B).proposedEnds[0].otherSectionId).toBe(ID_Y)
  })

  it("cites Last seen to both maps once a person has confirmed the end", () => {
    const last = claim(ID_C, "Last seen")
    expect(last.value).toBe("1931 edition, not on 1937")
    expect(last.citations.map((c) => c.role)).toEqual([
      "map_shows",
      "map_omits",
    ])
    expect(section(ID_C).proposedEnds).toEqual([])
  })

  it("never lists or counts a line traced as gone", () => {
    expect(network.sections.map((s) => s.id)).not.toContain(ID_X)
    expect(editionRows(network).flatMap((g) => g.sections)).toHaveLength(3)
  })

  it("names who proposed a link only when it is a tool", () => {
    expect(section(ID_A).proposedEnds[0].proposer).toBe("stitch")
    // Store says a person asserted the link, or does not say who: no name.
    for (const kind of ["person", null]) {
      const links = storeLinks().map((l) => ({ ...l, asserted_by_kind: kind }))
      const named = toSummary("Gas network", storeRows(), { links })
      expect(JSON.stringify(named)).not.toContain("stitch")
    }
  })

  it("has a proposed end from the list, its route once the section is read", () => {
    const summary = toSummary("Gas network", storeRows(), {
      links: storeLinks(),
    })
    const [end] = summary.sections.find((s) => s.id === ID_A)!.proposedEnds
    expect(end).toMatchObject({ id: "link-end", kind: "end", citations: [] })
    expect(end.geometry).toBeUndefined()
    expect(section(ID_A).proposedEnds[0].geometry).toBeDefined()
  })

  it("draws the route as traced, in two ordinates", () => {
    expect(section(ID_A).geometry).toEqual({
      type: "LineString",
      coordinates: [
        [0, 10],
        [1, 10],
      ],
    })
    // The claim it is, from the same read: what a moved line replaces.
    expect(section(ID_A).lineClaimId).toMatch(/^route-1931/)
  })

  it("shows the year as First seen and leaves Build date Unknown", () => {
    expect(claim(ID_A, "First seen").value).toBe("1931 edition")
    expect(claim(ID_A, "First seen").citations[0].source).toBe(
      "Invented trunk line map, 1931"
    )
    expect(claim(ID_A, "Build date").value).toBeNull()
    expect(claim(ID_A, "Last seen").value).toBeNull()
  })

  it("shows accepted claims as cited values and the rest as Unknown", () => {
    expect(claim(ID_B, "Diameter").value).toBe("12 in")
    expect(claim(ID_B, "Diameter").citations[0].quote).toBe('"12 IN."')
    expect(claim(ID_B, "Status").value).not.toBe("operational")
    expect(claim(ID_B, "Geometry").value).toBe("2 points, traced")
    expect(claim(ID_A, "Diameter").value).toBeNull()
  })

  it("shows a candidate claim as a proposal, never as a cited value", () => {
    // Beside the accepted value, never in place of it.
    const diameter = claim(ID_B, "Diameter")
    expect(diameter.value).toBe("12 in")
    expect(diameter.proposals.map((p) => p.value)).toEqual(["16 in"])
  })

  it("leaves a section with no label unnamed, under a short code", () => {
    expect(section(ID_A).name).toBeNull()
    expect(section(ID_A).code).toBe(shortId(ID_A)) // the random end of the id
    expect(section(ID_C).name).toBe("Dale to Elm")
  })

  it("names whoever asserted a claim in a section's detail only, never in the list", () => {
    const features = storeFeatures().map((f) => ({
      ...f,
      claims: f.claims.map((c) => ({ ...c, asserted_by_name: "A. Tracer" })),
    }))
    const summary = toSummary("Gas network", storeRows())
    expect(JSON.stringify(summary)).not.toContain("A. Tracer")
    const out = toNetwork("Gas network", storeRows(), features)
    const geometry = out.sections[0].claims!.find(
      (c) => c.attribute === "Geometry"
    )!
    expect(geometry.entries?.[0]).toMatchObject({ setBy: "A. Tracer" })
  })

  it("puts a section confirmed part of a line in that pipeline", () => {
    const rows = storeRows().map((row) =>
      row.section_id === ID_A ? { ...row, line_id: "line-1" } : row
    )
    const out = toNetwork("Gas network", rows, storeFeatures())
    expect(out.sections.find((s) => s.id === ID_A)?.pipelineId).toBe("line-1")
    expect(out.pipelines.map((p) => p.id)).toEqual(["line-1"])
  })

  describe("pipelines", () => {
    const piped = toNetwork("Gas network", storeRows(), storeFeatures(), {
      links: storeMemberships(),
      lines: storeLines(),
    })
    const of = (id: string) => piped.sections.find((s) => s.id === id)!
    const line = (id: string) => piped.pipelines.find((p) => p.id === id)!

    it("puts a section in a pipeline only once the link is confirmed", () => {
      expect(of(ID_A).pipelineId).toBe(LINE_1)
      expect(of(ID_B).pipelineId).toBeNull()
      expect(of(ID_C).pipelineId).toBeNull()
    })

    it("shows a proposed part_of link as a proposed membership", () => {
      expect(of(ID_B).proposedMemberships).toEqual([
        {
          id: "link-part-b",
          pipelineId: LINE_2,
          score: 0.7,
          proposer: "stitch",
        },
      ])
      // A rejected link is nothing.
      expect(of(ID_C).proposedMemberships).toEqual([])
      expect(of(ID_A).proposedMemberships).toEqual([])
    })

    it("names a pipeline from its name claim, or leaves it Unknown", () => {
      expect(line(LINE_1).name).toBe("Alder trunk")
      expect(line(LINE_2).name).toBeNull()
      expect(line(LINE_2).code).toBe(shortId(LINE_2))
      expect(line(LINE_2).claims).toEqual([])
    })

    it("keeps every owner of a pipeline with its period, never merged", () => {
      const owners = line(LINE_1).claims.filter((c) => c.attribute === "Owner")
      expect(owners.map((c) => [c.value, c.valid])).toEqual(
        expect.arrayContaining([
          ["Alder Gas Co.", "../1931"],
          ["Yew Fuel Co.", "1936/.."],
        ])
      )
      expect(owners).toHaveLength(2)
      expect(owners[0].citations[0]).toMatchObject({
        role: "states",
        locator: "p. 41",
      })
    })

    it("shows a candidate on a pipeline as a proposal on an Unknown row", () => {
      const operator = line(LINE_1).claims.find(
        (c) => c.attribute === "Operator"
      )!
      expect(operator.value).toBeNull()
      expect(operator.proposals.map((p) => p.value)).toEqual(["Alder Gas Co."])
    })

    const row = (network: typeof piped, id: string, attribute: string) =>
      network.sections
        .find((s) => s.id === id)!
        .values.find((v) => v.attribute === attribute)
    const withOwnOwner = (value: string) => {
      const features = storeFeatures()
      features[0].claims.push({
        id: "a-owner",
        attribute_key: "owner",
        value_text: value,
        value_num: null,
        value_unit: null,
        value_geom: null,
        status: "accepted",
        created_at: "2026-11-20T10:00:00Z",
        citations: [
          {
            source_id: "j",
            source_kind: "issue",
            source_title: "Invented Gas Journal",
            role: "states",
          },
        ],
      })
      return toNetwork("Gas network", rowsFor(features), features, {
        links: storeMemberships(),
        lines: storeLines(),
      })
    }

    it("shows a section's own owner in no pipeline, unmarked", () => {
      expect(row(piped, ID_B, "Owner")).toEqual({
        attribute: "Owner",
        value: "Alder Gas Co.",
        proposals: 0,
      })
    })

    it("reads its pipeline's owners, all of them, when it has none of its own", () => {
      expect(row(piped, ID_A, "Owner")).toEqual({
        attribute: "Owner",
        value: "Yew Fuel Co., Alder Gas Co.",
        proposals: 0,
        fromPipeline: true,
      })
      const owner = of(ID_A).claims!.find((c) => c.attribute === "Owner")!
      expect(owner.entries!.map((e) => [e.value, e.fromPipeline])).toEqual([
        ["Yew Fuel Co.", LINE_1],
        ["Alder Gas Co.", LINE_1],
      ])
    })

    it("is Unknown in no pipeline with no owner of its own", () => {
      expect(row(piped, ID_C, "Owner")?.value).toBeNull()
      expect(row(piped, ID_C, "Operator")?.value).toBeNull()
    })

    it("leaves its own owner unmarked when it is one of the pipeline's", () => {
      expect(row(withOwnOwner("Alder Gas Co."), ID_A, "Owner")).toEqual({
        attribute: "Owner",
        value: "Alder Gas Co.",
        proposals: 0,
      })
    })

    it("marks its own owner when it is not the pipeline's, and shows its own alone", () => {
      expect(row(withOwnOwner("Harlow Gas Co."), ID_A, "Owner")).toEqual({
        attribute: "Owner",
        value: "Harlow Gas Co.",
        proposals: 0,
        notice:
          "Differs from the pipeline, which has Yew Fuel Co., Alder Gas Co. One of the two may be wrong.",
      })
    })

    it("has a Name row only when the section holds a name claim", () => {
      expect(of(ID_A).values.map((v) => v.attribute)).not.toContain("Name")
      const features = storeFeatures()
      features[0].claims.push({
        id: "a-name",
        attribute_key: "name",
        value_text: "Ash spur",
        value_num: null,
        value_unit: null,
        value_geom: null,
        status: "candidate",
        created_at: "2026-11-20T10:00:00Z",
        citations: [
          {
            source_id: "j",
            source_kind: "issue",
            source_title: "Invented Gas Journal",
            role: "states",
          },
        ],
      })
      const named = toNetwork("Gas network", rowsFor(features), features)
      expect(named.sections[0].values[0]).toEqual({
        attribute: "Name",
        value: null,
        proposals: 1,
      })
    })

    it("says the same in the list and the detail, the pipeline's values included", () => {
      for (const network of [piped, withOwnOwner("Harlow Gas Co.")]) {
        for (const section of network.sections) {
          expect(claimValues(section.claims!)).toEqual(section.values)
        }
      }
    })

    it("lists pipelines, then the proposed one, and every section apart", () => {
      expect(
        summarise(piped, undefined, "pipelines").map((g) => [g.id, g.kind])
      ).toEqual([
        [LINE_1, "pipeline"],
        [LINE_2, "proposed"],
      ])
      // Unplaced: what is in no pipeline, a section only proposed among them.
      expect(
        summarise(piped, undefined, "unplaced")
          .flatMap((g) => g.sections.map((s) => s.id))
          .sort()
      ).toEqual([ID_B, ID_C].sort())
      expect(
        editionRows(piped).flatMap((g) => g.sections.map((s) => s.id))
      ).toEqual([ID_A, ID_C, ID_B])
    })
  })

  it("says so when store has nothing, or a section has no route", () => {
    expect(() => toNetwork("Gas network", [], [])).toThrow(StoreError)
    const broken = storeRows().map((r) => ({ ...r, geometry: null }))
    let detail = ""
    try {
      toSummary("Gas network", broken)
    } catch (error) {
      if (error instanceof StoreError) detail = error.detail
    }
    expect(detail).toMatch(/has no route/)
  })

  it("lists the sections under the edition that first shows them", () => {
    const groups = editionRows(network)
    // C ended before 1937: it is still listed, under the edition it is on.
    expect(groups.map((g) => [g.name, g.sections.map((s) => s.id)])).toEqual([
      ["First seen in the 1931 edition", [ID_A, ID_C]],
      ["First seen in the 1937 edition", [ID_B]],
    ])
    // No pipelines in store: none are listed, and every section is unplaced.
    expect(summarise(network, undefined, "pipelines")).toEqual([])
    expect(summarise(network, undefined, "unplaced")).toEqual(groups)
    expect(groups.every((g) => g.unassigned)).toBe(true)
  })
})

describe("attributeStoreKey", () => {
  it("names store's claim key for an attribute that can be written", () => {
    expect(attributeStoreKey("Diameter")).toBe("diameter")
    expect(attributeStoreKey("Status")).toBe("status")
    expect(attributeStoreKey("Geometry")).toBe("route")
  })

  it("says null for an attribute store has no claim slot for yet", () => {
    expect(attributeStoreKey("First seen")).toBeNull()
    expect(attributeStoreKey("Last seen")).toBeNull()
    expect(attributeStoreKey("Build date")).toBeNull()
  })

  it("says null for an attribute store does not know at all", () => {
    expect(attributeStoreKey("Not a real attribute")).toBeNull()
  })
})

describe("a line a person moved", () => {
  const MOVED = {
    type: "LineString",
    coordinates: [
      [-101.2, 31.4],
      [-101, 31.5],
      [-100.8, 31.6],
    ],
  }

  it("reads as its points, with the line it replaced", () => {
    const [feature] = storeFeatures().filter((f) => f.id === ID_B)
    const route = feature.claims.find((c) => c.attribute_key === "route")!
    const replacement = {
      ...route,
      id: "route-moved",
      value_geom: MOVED,
      asserted_by_name: "Sample Person",
      asserted_by_kind: "person",
    }
    const was = {
      ...route,
      status: "rejected",
      reviews: [{ verdict: "correct", replaced_by_claim_id: "route-moved" }],
    }
    const detail = toDetail(
      { ...feature, claims: [was, replacement] },
      { proposedEnds: [] }
    )
    const row = detail.claims.find((c) => c.attribute === "Geometry")!
    expect(row).toMatchObject({ id: "route-moved", value: "3 points, traced" })
    expect(row.entries).toMatchObject([
      {
        setBy: "Sample Person",
        replaced: ["2 points, traced"],
        replacedLine: was.value_geom,
      },
    ])
  })

  it("keeps who traced it first, however often it was moved since", () => {
    const [feature] = storeFeatures().filter((f) => f.id === ID_B)
    const route = feature.claims.find((c) => c.attribute_key === "route")!
    const line = (
      id: string,
      name: string,
      replacedBy?: string,
      kind = "person"
    ) => ({
      ...route,
      id,
      asserted_by_name: name,
      asserted_by_kind: kind,
      status: replacedBy ? "rejected" : "accepted",
      reviews: replacedBy
        ? [{ verdict: "correct", replaced_by_claim_id: replacedBy }]
        : [],
    })
    const tracer = (claims: (typeof route)[]) =>
      toDetail({ ...feature, claims }, { proposedEnds: [] }).firstTracer
    const moves = [
      line("r3", "Second Editor"),
      line("r2", "First Editor", "r3"),
    ]
    expect(tracer([...moves, line("r1", "A. Tracer", "r2")])).toBe("A. Tracer")
    expect(tracer([line("r1", "A. Tracer")])).toBe("A. Tracer")
    expect(
      tracer([...moves, line("r1", "import", "r2", "pipeline")])
    ).toBeNull()
    expect(tracer([])).toBeNull()
  })

  it("counts the points of every part of a line in parts", () => {
    const [row] = storeRows().filter((r) => r.section_id === ID_B)
    const parts = [
      MOVED.coordinates,
      [
        [-100, 31],
        [-99, 31],
      ],
    ]
    const { sections } = toSummary("Gas network", [
      {
        ...row,
        whole_route: null,
        geometry: { type: "MultiLineString", coordinates: parts },
      },
    ])
    expect(
      sections[0].values.find((v) => v.attribute === "Geometry")?.value
    ).toBe("5 points, traced")
  })
})

describe("the list and the detail", () => {
  it("say the same for every section, inherited claims included", () => {
    const summary = toSummary("Gas network", storeRows(), {
      links: storeLinks(),
    })
    const features = new Map(storeFeatures().map((f) => [f.id, f]))
    for (const section of summary.sections) {
      const detail = toDetail(features.get(section.id)!, section, {
        removals: storeRemovals(),
      })
      expect(claimValues(detail.claims)).toEqual(section.values)
    }
    // C has a claim from its history: it counts in the list as in the
    // panel. It is the latest, and follows the other: history, no mark.
    const c = summary.sections.find((s) => s.id === ID_C)!
    expect(c.values.find((v) => v.attribute === "Status")).toEqual({
      attribute: "Status",
      value: "decommissioned",
      proposals: 0,
    })
  })

  it("names where a claim from a section's history comes from", () => {
    const status = claim(ID_C, "Status")
    const own = status.citations.filter((c) => c.inheritedFrom === undefined)
    const inherited = status.citations.filter((c) => c.inheritedFrom === ID_Z)
    expect(own.map((c) => c.role)).toEqual(["map_shows"])
    expect(inherited.map((c) => c.role)).toEqual(["map_omits"])
    // Last seen: the last map that shows C is C's own; the one that does not is Z's.
    expect(
      claim(ID_C, "Last seen").citations.map((c) => c.inheritedFrom ?? null)
    ).toEqual([null, ID_Z])
    // The route is C's own: the line traced as gone has its own, not C's.
    expect(
      claim(ID_C, "Geometry").citations.map((c) => c.inheritedFrom ?? null)
    ).toEqual([null])
    // C stays C: one section, its own id and route.
    expect(network.sections.filter((s) => s.id === ID_Z)).toEqual([])
  })
})

describe("a fact's claims, one entry each", () => {
  const diameter = (features = factFeatures()) =>
    factNetwork(features).sections[0].claims!.find(
      (c) => c.attribute === "Diameter"
    )!

  it("keeps each accepted claim apart, newest first, then each proposal", () => {
    expect(diameter().entries!.map((e) => [e.id, e.value, e.state])).toEqual([
      ["d-hand", "8 in", "accepted"],
      ["d-cite", "10 in", "accepted"],
      ["d-proposed", "16 in", "proposed"],
    ])
  })

  it("keeps every citation of a proposal", () => {
    const proposal = diameter().entries!.find((e) => e.state === "proposed")!
    expect(proposal.citations.map((c) => c.source)).toEqual([
      "First journal",
      "Second journal",
    ])
  })

  it("counts accepted claims with no citation, never as a value", () => {
    expect(diameter().uncited).toBe(1)
    expect(diameter().entries!.map((e) => e.value)).not.toContain("30 in")
  })

  it("names a tool as finder, the reviewer as accepter, and a person's own claim as set by them", () => {
    const [hand, cite] = diameter().entries!
    expect(cite).toMatchObject({
      foundBy: "cite",
      acceptedBy: "Sample Person",
      // Whole, with its time: History says when the accept was made.
      acceptedAt: "2026-11-25T09:00:00Z",
    })
    expect(cite.setBy).toBeUndefined()
    expect(hand).toMatchObject({ setBy: "Sample Person" })
    expect(hand.foundBy).toBeUndefined()
  })

  it("says which value a person's correction replaced", () => {
    const features = factFeatures()
    const claims = features[0].claims
    // d-cite was corrected to d-hand: rejected, pointing at its replacement.
    const cite = claims.find((c) => c.id === "d-cite")!
    cite.status = "rejected"
    cite.reviews = [
      {
        verdict: "correct",
        reviewer_name: "Sample Person",
        created_at: "2026-11-26T10:00:00Z",
        replaced_by_claim_id: "d-hand",
      },
    ]
    const entries = diameter(features).entries!
    expect(entries.map((e) => e.value)).toEqual(["8 in", "16 in"])
    expect(entries[0].replaced).toEqual(["10 in"])
  })

  it("says a claim from the section's history is the other feature's", () => {
    const c = section(ID_C)
      .claims!.find((x) => x.attribute === "Status")!
      .entries!.find((e) => e.inheritedFrom)
    expect(c?.inheritedFrom).toBe(ID_Z)
    expect(c?.citations.every((x) => x.inheritedFrom === ID_Z)).toBe(true)
  })
})

describe("a row: what holds now", () => {
  const row = (attribute: string, features = factFeatures()) =>
    factNetwork(features).sections[0].values.find(
      (v) => v.attribute === attribute
    )!

  it("shows the latest of two diameters and says they disagree", () => {
    expect(row("Diameter")).toEqual({
      attribute: "Diameter",
      value: "8 in",
      num: 8,
      conflict: true,
      proposals: 1,
      notice:
        "Sources disagree: 8 in and 10 in. A section has one size for its whole life.",
    })
  })

  it("says two diameters disagree even when their years follow each other, as store does", () => {
    const features = factFeatures()
    features[0].claims.find((c) => c.id === "d-hand")!.valid_edtf = "1936/1940"
    expect(row("Diameter", features)).toMatchObject({
      value: "8 in",
      notice:
        "Sources disagree: 8 in and 10 in. A section has one size for its whole life.",
    })
  })

  it("takes one size in inches and in millimetres as one, unmarked", () => {
    const features = factFeatures()
    const hand = features[0].claims.find((c) => c.id === "d-hand")!
    hand.value_num = 254
    hand.value_unit = "mm"
    expect(row("Diameter", features)).toMatchObject({ value: "254 mm" })
    expect(row("Diameter", features).notice).toBeUndefined()
  })

  it("says the same in the list and in the detail, notice included", () => {
    const network = factNetwork()
    const [section] = network.sections
    expect(claimValues(section.claims!)).toEqual(section.values)
  })
})

describe("Build date, read from the status", () => {
  const withStatus = (...claims: ReturnType<typeof factClaim>[]) => {
    const features = factFeatures()
    features[0].claims = [
      ...features[0].claims.filter((c) => c.attribute_key !== "status"),
      ...claims,
    ]
    return factNetwork(features).sections[0]
  }
  const building = factClaim(
    "uc",
    "status",
    { value_text: "under_construction" },
    { valid_edtf: "1939", created_at: "2026-11-20T10:00:00Z" }
  )
  const running = factClaim(
    "op",
    "status",
    { value_text: "operational" },
    { valid_edtf: "1940/..", created_at: "2026-11-21T10:00:00Z" }
  )
  const value = (section: ReturnType<typeof withStatus>, attribute: string) =>
    section.values.find((v) => v.attribute === attribute)?.value

  it("reads under construction and in operation, each cited to a text, as a span", () => {
    const section = withStatus(building, running)
    expect(value(section, "Build date")).toBe("1939 to 1940")
    // Status shows what holds latest.
    expect(value(section, "Status")).toBe("operational")
  })

  it("shows the status claims it is read from as its cards", () => {
    const section = withStatus(building, running)
    const build = section.claims!.find((c) => c.attribute === "Build date")!
    // In the order they happened: built, then in operation.
    expect(build.entries!.map((e) => [e.id, e.value])).toEqual([
      ["uc", "Under construction"],
      ["op", "In operation"],
    ])
    expect(claimValues(section.claims!)).toEqual(section.values)
  })

  it("never reads it from a status cited only to a map", () => {
    const section = withStatus(
      factClaim(
        "op-map",
        "status",
        { value_text: "operational" },
        { valid_edtf: "1931", citations: [map(1931)] }
      )
    )
    expect(value(section, "Build date")).toBeNull()
    expect(value(section, "Status")).toBe("Shown by 1931")
  })
})

describe("a section's links to other sections", () => {
  const link = (
    id: string,
    from: string,
    to: string,
    relation: string,
    status = "confirmed"
  ) => ({
    id,
    from_feature_id: from,
    to_feature_id: to,
    relation,
    status,
  })
  const sections = new Set([ID_A, ID_B, ID_C])
  const linksOf = (id: string, links: ReturnType<typeof link>[]) => {
    const feature = { ...storeFeatures().find((f) => f.id === id)!, links }
    return toDetail(
      feature,
      { proposedEnds: [] },
      {
        isSection: (x) => sections.has(x),
      }
    ).links
  }

  it("reads same as and overlaps the same from either end", () => {
    const links = [
      link("l1", ID_A, ID_B, "same_as", "proposed"),
      link("l2", ID_C, ID_A, "overlaps"),
    ]
    expect(linksOf(ID_A, links)).toEqual([
      {
        id: "l1",
        relation: "same_as",
        otherSectionId: ID_B,
        status: "proposed",
      },
      {
        id: "l2",
        relation: "overlaps",
        otherSectionId: ID_C,
        status: "confirmed",
      },
    ])
  })

  it("reads a cut as cut into from the section cut, and cut from on the piece", () => {
    const links = [link("l3", ID_A, ID_B, "split_into")]
    expect(linksOf(ID_A, links).map((l) => l.relation)).toEqual(["cut_into"])
    expect(linksOf(ID_B, links).map((l) => l.relation)).toEqual(["cut_from"])
  })

  it("leaves out a link to a line traced as gone, a rejected one, and any other relation", () => {
    const links = [
      link("l4", ID_X, ID_A, "same_as", "proposed"),
      link("l5", ID_B, ID_A, "same_as", "rejected"),
      link("l6", ID_A, LINE_1, "part_of"),
      link("l7", ID_A, ID_B, "parallel_to"),
    ]
    expect(linksOf(ID_A, links)).toEqual([])
  })

  it("reads a confirmed link to a line traced as gone, with the year of the map that leaves it out", () => {
    const gone = storeRemovals()[0]
    const feature = {
      ...storeFeatures().find((f) => f.id === ID_A)!,
      links: [link("l8", gone.id, ID_A, "same_as")],
      inherited_claims: gone.claims.map((c) => ({
        ...c,
        inherited_from: gone.id,
      })),
    }
    const year = Number(gone.dates?.time_end?.slice(0, 4))
    expect(
      toDetail(
        feature,
        { proposedEnds: [] },
        { isSection: (x) => sections.has(x) }
      ).links
    ).toEqual([
      {
        id: "l8",
        relation: "same_as",
        otherSectionId: gone.id,
        status: "confirmed",
        gone: true,
        goneYear: year,
      },
    ])
  })

  it("reads one whose map has no date without a year", () => {
    const gone = storeRemovals()[0]
    const feature = {
      ...storeFeatures().find((f) => f.id === ID_A)!,
      links: [link("l9", gone.id, ID_A, "overlaps")],
      inherited_claims: gone.claims.map((c) => ({
        ...c,
        inherited_from: gone.id,
        citations: c.citations.map((x) => ({ ...x, as_of_edtf: null })),
      })),
    }
    expect(
      toDetail(
        feature,
        { proposedEnds: [] },
        { isSection: (x) => sections.has(x) }
      ).links
    ).toEqual([
      {
        id: "l9",
        relation: "overlaps",
        otherSectionId: gone.id,
        status: "confirmed",
        gone: true,
      },
    ])
  })

  it("leaves out a confirmed link to a feature that is not listed and lends no end", () => {
    expect(linksOf(ID_A, [link("l10", ID_X, ID_A, "same_as")])).toEqual([])
  })

  it("takes the year only from an accepted end, not from a proposed or rejected one", () => {
    const gone = storeRemovals()[0]
    const ended = gone.claims.find((c) => c.attribute_key === "status")!
    const early = {
      ...ended,
      id: "early",
      status: "rejected",
      citations: ended.citations.map((x) => ({ ...x, as_of_edtf: "1901" })),
    }
    const feature = {
      ...storeFeatures().find((f) => f.id === ID_A)!,
      links: [link("l11", gone.id, ID_A, "same_as")],
      inherited_claims: [ended, early].map((c) => ({
        ...c,
        inherited_from: gone.id,
      })),
    }
    expect(
      toDetail(
        feature,
        { proposedEnds: [] },
        { isSection: (x) => sections.has(x) }
      ).links?.[0]?.goneYear
    ).toBe(Number(gone.dates?.time_end?.slice(0, 4)))
  })
})

describe("a quantity's number", () => {
  /** Ash to Oak with only these diameter claims, cited and accepted. */
  const withDiameters = (...claims: ReturnType<typeof factClaim>[]) => {
    const features = factFeatures()
    features[0].claims = [
      ...features[0].claims.filter((c) => c.attribute_key !== "diameter"),
      ...claims,
    ]
    return features
  }
  const diameterOf = (
    features: ReturnType<typeof factFeatures>,
    rows = rowsFor(features)
  ) =>
    toNetwork("Fact test network", rows, features).sections[0].values.find(
      (v) => v.attribute === "Diameter"
    )!

  it("gives a diameter in millimetres as inches, its words as written", () => {
    const features = withDiameters(
      factClaim("d-mm", "diameter", { value_num: 254, value_unit: "mm" })
    )
    expect(diameterOf(features)).toMatchObject({ value: "254 mm", num: 10 })
  })

  it("gives the number of the size the row shows while two sizes disagree, and says so", () => {
    const row = diameterOf(factFeatures())
    expect(row).toMatchObject({ value: "8 in", num: 8, conflict: true })
  })

  it("leaves an Unknown diameter Unknown: no number, never 0", () => {
    const row = diameterOf(withDiameters())
    expect(row.value).toBeNull()
    expect(row).not.toHaveProperty("num")
    expect(row).not.toHaveProperty("conflict")
  })

  it("reads the diameter from its claims", () => {
    const features = withDiameters(
      factClaim("d-in", "diameter", { value_num: 12, value_unit: "in" })
    )
    expect(diameterOf(features)).toMatchObject({ num: 12 })
  })

  it("lists a road's gauge and lanes, each with its number", () => {
    const features = factFeatures()
    features[0].claims = [
      ...features[0].claims.filter((c) => c.attribute_key !== "diameter"),
      factClaim("g", "gauge", { value_num: 7, value_unit: "m" }),
      factClaim("l", "lanes", { value_num: 2, value_unit: "lanes" }),
    ]
    const values = toSummary("Road network", rowsFor(features), {
      network: "road",
    }).sections[0].values
    expect(values.find((v) => v.attribute === "Gauge")).toMatchObject({
      num: 7,
    })
    expect(values.find((v) => v.attribute === "Lanes")).toMatchObject({
      num: 2,
    })
    expect(values.map((v) => v.attribute)).not.toContain("Diameter")
    expect(values.map((v) => v.attribute)).not.toContain("Voltage")
  })

  it("marks two operators that do not say when, with why", () => {
    const features = factFeatures()
    features[0].claims = [
      ...features[0].claims,
      factClaim("o1", "operator", { value_text: "Sample Gas Co." }),
      factClaim("o2", "operator", { value_text: "Other Gas Co." }),
    ]
    const operator = toNetwork(
      "Fact test network",
      rowsFor(features),
      features
    ).sections[0].values.find((v) => v.attribute === "Operator")
    expect(operator?.notice).toMatch(/Sample Gas Co\. and Other Gas Co\./)
  })

  it("gives the opened section the same number as its row", () => {
    const features = withDiameters(
      factClaim("d-mm", "diameter", { value_num: 254, value_unit: "mm" })
    )
    const section = toNetwork("Fact test network", rowsFor(features), features)
      .sections[0]
    expect(claimValues(section.claims!)).toEqual(section.values)
  })
})
