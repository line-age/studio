import { afterEach, describe, expect, it, vi } from "vitest"

import sample from "../../public/fixtures/sample.json"

import { testNetwork } from "@/test/network"

import {
  applyChange,
  inverseOf,
  newPipelineId,
  pipelineDecision,
  sendChange,
} from "./changes"
import { parseNetwork, withClaims, type Network } from "./schema"

/* Changes on the invented test network: in memory, and as sent to store. */

const sectionOf = (network: Network, id: string) =>
  network.sections.find((s) => s.id === id)!

/** The test network with s-1 also proposed into p-3, as if a tool grouped it. */
function withPlacedProposal(): Network {
  const network = testNetwork()
  return parseNetwork({
    ...network,
    sections: network.sections.map((s) =>
      s.id === "s-1"
        ? {
            ...s,
            membershipId: "link-s1",
            proposedMemberships: [
              { id: "pm-2", pipelineId: "p-3", score: 0.6, proposer: "stitch" },
            ],
          }
        : s
    ),
  })
}

describe("applyChange on the sample", () => {
  it("makes a new pipeline, with no name, from the sections", () => {
    const after = applyChange(
      testNetwork(),
      { kind: "place", sectionIds: ["s-1", "s-4"], target: { kind: "new" } },
      "k"
    )
    const made = after.pipelines.find((p) => p.id === newPipelineId("k"))
    expect(made?.name).toBeNull()
    expect(sectionOf(after, "s-1").pipelineId).toBe(made?.id)
    expect(sectionOf(after, "s-4").pipelineId).toBe(made?.id)
  })

  it("gives a new pipeline's sections the owner a person gave it", () => {
    const after = applyChange(
      testNetwork(),
      {
        kind: "place",
        sectionIds: ["s-4"],
        target: {
          kind: "new",
          facts: [{ attribute: "Owner", value: "Calder Gas" }],
        },
      },
      "k"
    )
    expect(
      sectionOf(after, "s-4").values.find((v) => v.attribute === "Owner")
    ).toMatchObject({ value: "Calder Gas", fromPipeline: true })
  })

  it("makes a new pipeline with the name a person gave it, cited to their edit", () => {
    const after = applyChange(
      testNetwork(),
      {
        kind: "place",
        sectionIds: ["s-1"],
        target: { kind: "new", name: " Calder Valley " },
      },
      "k"
    )
    const made = after.pipelines.find((p) => p.id === newPipelineId("k"))!
    expect(made.name).toBe("Calder Valley")
    expect(made.claims).toMatchObject([
      {
        attribute: "Name",
        value: "Calder Valley",
        citations: [{ source: "Studio edit" }],
      },
    ])
  })

  it("adds and removes a pipeline's sections in one change", () => {
    const network = testNetwork()
    const pipelineId = sectionOf(network, "s-1").pipelineId!
    const outside = network.sections.find((s) => s.pipelineId !== pipelineId)!
    const after = applyChange(
      network,
      { kind: "members", pipelineId, add: [outside.id], remove: ["s-1"] },
      "k"
    )
    expect(sectionOf(after, outside.id).pipelineId).toBe(pipelineId)
    expect(sectionOf(after, "s-1").pipelineId).toBeNull()
  })

  it("sets a pipeline's own claims, the name too, with the note as the quote", () => {
    const network = testNetwork()
    const pipeline = network.pipelines[0]
    const after = applyChange(
      network,
      {
        kind: "edit-pipeline",
        pipelineId: pipeline.id,
        edits: [
          { attribute: "Name", value: "Calder Valley" },
          { attribute: "Operator", value: "Birch Transmission" },
        ],
        note: "renamed in 1950",
      },
      "k"
    )
    const edited = after.pipelines.find((p) => p.id === pipeline.id)!
    expect(edited.name).toBe("Calder Valley")
    expect(edited.claims.find((c) => c.attribute === "Operator")).toMatchObject(
      {
        value: "Birch Transmission",
        citations: [{ source: "Studio edit", quote: "renamed in 1950" }],
      }
    )
  })

  it("takes a section out", () => {
    const after = applyChange(
      testNetwork(),
      { kind: "place", sectionIds: ["s-1"], target: { kind: "none" } },
      "k"
    )
    expect(sectionOf(after, "s-1").pipelineId).toBeNull()
  })

  it("confirms a proposed pipeline whole, leaving a placed section where it is", () => {
    const network = withPlacedProposal()
    const decision = pipelineDecision(network, "p-3")!
    expect(decision.confirms.map((c) => c.section.id)).toEqual(["s-4"])
    expect(decision.placed.map((s) => s.id)).toEqual(["s-1"])
    const after = applyChange(
      network,
      { kind: "decide-pipeline", pipelineId: "p-3", verdict: "confirm" },
      "k"
    )
    expect(sectionOf(after, "s-4").pipelineId).toBe("p-3")
    expect(sectionOf(after, "s-1").pipelineId).toBe("p-1")
    expect(sectionOf(after, "s-1").proposedMemberships).toHaveLength(1)
  })

  it("rejects a proposed pipeline whole", () => {
    const after = applyChange(
      withPlacedProposal(),
      { kind: "decide-pipeline", pipelineId: "p-3", verdict: "reject" },
      "k"
    )
    expect(after.sections.flatMap((s) => s.proposedMemberships)).toEqual([])
  })

  it("accepts a candidate claim: its value is cited now", () => {
    const at = {
      owner: "section" as const,
      ownerId: "s-2",
      attribute: "Diameter",
      index: 0,
    }
    const after = applyChange(
      testNetwork(),
      { kind: "decide-claim", at, verdict: "confirm" },
      "k"
    )
    const claim = sectionOf(after, "s-2").claims!.find(
      (c) => c.attribute === "Diameter"
    )!
    expect(claim.value).toBe("8 in")
    expect(claim.citations.length).toBeGreaterThan(0)
    expect(claim.proposals).toEqual([])
    // Who accepted it and when, as store keeps them: History tells it.
    expect(claim.entries).toEqual([
      expect.objectContaining({
        value: "8 in",
        state: "accepted",
        acceptedBy: "You",
        acceptedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
      }),
    ])
  })

  /** s-2 with an accepted fact beside one proposed, as the test asks. */
  function withFact(
    attribute: string,
    accepted: { value: string; valid?: string },
    proposed: { value: string; valid?: string }
  ) {
    const network = testNetwork()
    return {
      ...network,
      sections: network.sections.map((s) =>
        s.id !== "s-2"
          ? s
          : withClaims(s, [
              {
                attribute,
                ...accepted,
                citations: [{ source: "1931 edition" }],
                proposals: [
                  {
                    ...proposed,
                    foundBy: "cite",
                    citation: { source: "Plains Gas Review, 1953" },
                  },
                ],
              },
            ])
      ),
    }
  }

  const decided = (
    network: Network,
    attribute: string,
    verdict: "confirm" | "reject"
  ) =>
    sectionOf(
      applyChange(
        network,
        {
          kind: "decide-claim",
          at: { owner: "section", ownerId: "s-2", attribute, index: 0 },
          verdict,
        },
        "k"
      ),
      "s-2"
    ).claims!.find((c) => c.attribute === attribute)!

  it("accepts beside the old value, never in its place; two sizes are marked", () => {
    const claim = decided(
      withFact("Diameter", { value: "16 in" }, { value: "18 in" }),
      "Diameter",
      "confirm"
    )
    expect(claim.entries!.map((e) => [e.value, e.state])).toEqual([
      ["16 in", "accepted"],
      ["18 in", "accepted"],
    ])
    expect(claim.entries![1].foundBy).toBe("cite")
    expect(claim.notice).toMatch(/one size for its whole life/)
  })

  it("does not mark owners whose years follow each other", () => {
    const claim = decided(
      withFact(
        "Owner",
        { value: "Alder Gas Co.", valid: "1929/1935" },
        { value: "Birch Gas Co.", valid: "1936/1950" }
      ),
      "Owner",
      "confirm"
    )
    expect(claim.notice).toBeUndefined()
    expect(claim.entries!.filter((e) => e.state === "accepted")).toHaveLength(2)
  })

  it("decides nothing when no claim matches the proposal, rather than half", () => {
    const network = withFact("Diameter", { value: "16 in" }, { value: "18 in" })
    const before = sectionOf(network, "s-2").claims!.find(
      (c) => c.attribute === "Diameter"
    )!
    const after = sectionOf(
      applyChange(
        network,
        {
          kind: "decide-claim",
          at: {
            owner: "section",
            ownerId: "s-2",
            attribute: "Diameter",
            index: 3,
          },
          verdict: "confirm",
        },
        "k"
      ),
      "s-2"
    ).claims!.find((c) => c.attribute === "Diameter")!
    expect(after).toEqual(before)
  })

  it("an Operator accepted on a pipeline reaches its sections at once", () => {
    const network = testNetwork()
    const proposed = {
      ...network,
      pipelines: network.pipelines.map((p) =>
        p.id !== "p-1"
          ? p
          : {
              ...p,
              claims: [
                ...p.claims,
                {
                  attribute: "Operator",
                  value: null,
                  citations: [],
                  proposals: [
                    {
                      value: "Birch Pipe Co.",
                      foundBy: "cite",
                      citation: { source: "Invented Gas Review, 1940" },
                    },
                  ],
                },
              ],
            }
      ),
    }
    const after = applyChange(
      proposed,
      {
        kind: "decide-claim",
        at: {
          owner: "pipeline",
          ownerId: "p-1",
          attribute: "Operator",
          index: 0,
        },
        verdict: "confirm",
      },
      "k"
    )
    const member = after.sections.find((s) => s.pipelineId === "p-1")!
    expect(member.values.find((v) => v.attribute === "Operator")?.value).toBe(
      "Birch Pipe Co."
    )
  })

  it("rejects a proposal: it is gone, and the value stays as it was", () => {
    const claim = decided(
      withFact("Diameter", { value: "16 in" }, { value: "18 in" }),
      "Diameter",
      "reject"
    )
    expect(claim.value).toBe("16 in")
    expect(claim.proposals).toEqual([])
    expect(claim.entries!.map((e) => e.value)).toEqual(["16 in"])
  })
})

describe("moved lines on the sample", () => {
  const line = (...coordinates: [number, number][]) => ({
    type: "LineString" as const,
    coordinates,
  })
  const network = parseNetwork(sample)
  const [a, b, c] = network.sections
  const geometryOf = (n: Network, id: string) =>
    sectionOf(n, id).claims!.find((x) => x.attribute === "Geometry")!

  it("draws each one anew and keeps the line and the map it had", () => {
    const next = applyChange(
      network,
      {
        kind: "move-lines",
        moved: [
          { sectionId: a.id, geometry: line([-100, 31], [-99, 32]) },
          { sectionId: b.id, geometry: line([-100, 31], [-98, 33]) },
        ],
      },
      "k"
    )
    expect(sectionOf(next, a.id).geometry).toEqual(line([-100, 31], [-99, 32]))
    expect(sectionOf(next, b.id).geometry).toEqual(line([-100, 31], [-98, 33]))
    expect(sectionOf(next, c.id)).toBe(c)
    const was = geometryOf(network, a.id)
    expect(geometryOf(next, a.id)).toMatchObject({
      value: "2 points, traced",
      citations: was.citations,
      setBy: "You",
      replaced: [was.value],
      replacedLine: a.geometry,
    })
    // The list says the same as the claim, and every other fact is as it was.
    const values = (n: Network) =>
      sectionOf(n, a.id).values.filter((v) => v.attribute !== "Geometry")
    expect(values(next)).toEqual(values(network))
    expect(
      sectionOf(next, a.id).values.find((v) => v.attribute === "Geometry")
        ?.value
    ).toBe("2 points, traced")
  })
})

describe("sendChange to store", () => {
  afterEach(() => vi.unstubAllGlobals())

  const capture = () => {
    const fetch = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }))
    vi.stubGlobal("fetch", fetch)
    return () =>
      (fetch.mock.calls as [string, RequestInit][]).map(([url, init]) => [
        url,
        JSON.parse(String(init.body)),
      ])
  }

  it("confirms only the memberships of sections in no pipeline", async () => {
    const calls = capture()
    await sendChange(
      withPlacedProposal(),
      { kind: "decide-pipeline", pipelineId: "p-3", verdict: "confirm" },
      "k"
    )
    expect(calls()).toEqual([
      ["/store/bundles", { reviews: [{ link: "pm-1", verdict: "confirm" }] }],
    ])
  })

  it("moves a section with its membership's id", async () => {
    const calls = capture()
    await sendChange(
      withPlacedProposal(),
      {
        kind: "place",
        sectionIds: ["s-1"],
        target: { kind: "pipeline", pipelineId: "p-2" },
      },
      "k"
    )
    const [[, body]] = calls()
    expect(body.reviews).toEqual([{ link: "link-s1", verdict: "reject" }])
    expect(body.links[0]).toMatchObject({ from: "s-1", to: "p-2" })
  })

  it("makes a named pipeline in one bundle: the line, its links and its name", async () => {
    const calls = capture()
    await sendChange(
      testNetwork(),
      {
        kind: "place",
        sectionIds: ["s-4"],
        target: { kind: "new", name: "Calder Valley" },
      },
      "k"
    )
    const [[, body]] = calls()
    expect(body.features).toHaveLength(1)
    expect(body.links[0]).toMatchObject({ from: "s-4", to: "line" })
    expect(body.claims).toEqual([
      expect.objectContaining({
        feature: "line",
        attribute: "name",
        value_text: "Calder Valley",
      }),
    ])
    expect(body.sources[0]).toMatchObject({ title: "Studio edit" })
  })

  it("makes a pipeline with its facts in the same bundle, and says which it made", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() =>
        Promise.resolve(
          Response.json({ ids: { line: 77, "claim-0": 1, "claim-1": 2 } })
        )
      )
    )
    const made = await sendChange(
      testNetwork(),
      {
        kind: "place",
        sectionIds: ["s-4"],
        target: {
          kind: "new",
          facts: [
            { attribute: "Name", value: "Calder Valley" },
            { attribute: "Operator", value: " " },
            { attribute: "Status", value: "proposed" },
          ],
        },
      },
      "k"
    )
    expect(made).toEqual({ claimIds: ["1", "2"], pipelineId: "77" })
    const [, init] = vi.mocked(fetch).mock.calls[0]
    const body = JSON.parse(String(init?.body))
    expect(body.claims).toEqual([
      expect.objectContaining({
        feature: "line",
        attribute: "name",
        value_text: "Calder Valley",
        external_key: { system: "studio", key: "k:claim:line:name" },
      }),
      expect.objectContaining({
        feature: "line",
        attribute: "status",
        value_text: "proposed",
      }),
    ])
  })

  it("saves a pipeline's added and removed sections in one bundle", async () => {
    const calls = capture()
    const network = withPlacedProposal()
    const outside = network.sections.find(
      (s) => s.pipelineId === null && s.id !== "s-1"
    )!
    await sendChange(
      network,
      {
        kind: "members",
        pipelineId: sectionOf(network, "s-1").pipelineId!,
        add: [outside.id],
        remove: ["s-1"],
      },
      "k"
    )
    const all = calls()
    expect(all).toHaveLength(1)
    const [[url, body]] = all
    expect(url).toBe("/store/bundles")
    expect(body.reviews).toEqual([{ link: "link-s1", verdict: "reject" }])
    expect(body.links).toEqual([
      expect.objectContaining({ from: outside.id, status: "confirmed" }),
    ])
  })

  it("writes a pipeline's own claims on its line, refusing a value the rules do not allow", async () => {
    const calls = capture()
    const change = (value: string) =>
      sendChange(
        testNetwork(),
        {
          kind: "edit-pipeline",
          pipelineId: "p-1",
          edits: [{ attribute: "Owner", value }],
          note: "",
        },
        "k"
      )
    await change("Alder Gas Co.")
    expect(calls()[0][1].claims).toEqual([
      expect.objectContaining({
        feature: "p-1",
        attribute: "owner",
        value_text: "Alder Gas Co.",
      }),
    ])
    await expect(change("   ")).rejects.toThrow(/Give a value/)
    expect(calls()).toHaveLength(1)
  })

  it("replaces three joined lines in one call, with a key for each", async () => {
    const calls = capture()
    const geometry = {
      type: "LineString" as const,
      coordinates: [
        [-100, 31],
        [-99, 32],
      ] as [number, number][],
    }
    await sendChange(
      testNetwork(),
      {
        kind: "move-lines",
        moved: ["s-1", "s-2", "s-3"].map((sectionId) => ({
          sectionId,
          claimId: `route-${sectionId}`,
          geometry,
        })),
      },
      "save-1"
    )
    expect(calls()).toEqual([
      [
        "/store/sections",
        {
          sections: ["s-1", "s-2", "s-3"].map((id) => ({
            id,
            route: geometry,
            replaces: `route-${id}`,
            external_key: { system: "studio", key: `save-1:${id}` },
          })),
        },
      ],
    ])
  })

  it("sends nothing when a moved line's claim has no id", async () => {
    const calls = capture()
    await expect(
      sendChange(
        testNetwork(),
        {
          kind: "move-lines",
          moved: [
            {
              sectionId: "s-1",
              geometry: sectionOf(testNetwork(), "s-1").geometry,
            },
          ],
        },
        "k"
      )
    ).rejects.toThrow(/not saved yet/)
    expect(calls()).toEqual([])
  })

  it("refuses to move a section whose membership has no id", async () => {
    capture()
    await expect(
      sendChange(
        testNetwork(),
        { kind: "place", sectionIds: ["s-1"], target: { kind: "none" } },
        "k"
      )
    ).rejects.toThrow(/not saved yet/)
  })
})

describe("inverseOf: what Undo sends to store", () => {
  it("puts moved sections back where each was, one change per place", () => {
    const before = testNetwork()
    expect(
      inverseOf(
        before,
        {
          kind: "place",
          sectionIds: ["s-1", "s-3", "s-4"],
          target: { kind: "pipeline", pipelineId: "p-3" },
        },
        { claimIds: [] }
      )
    ).toEqual([
      {
        kind: "place",
        sectionIds: ["s-1"],
        target: { kind: "pipeline", pipelineId: "p-1" },
      },
      {
        kind: "place",
        sectionIds: ["s-3"],
        target: { kind: "pipeline", pipelineId: "p-2" },
      },
      { kind: "place", sectionIds: ["s-4"], target: { kind: "none" } },
    ])
  })

  it("takes back a named new pipeline's sections and rejects its name", () => {
    const undo = inverseOf(
      testNetwork(),
      {
        kind: "place",
        sectionIds: ["s-4"],
        target: { kind: "new", name: "X" },
      },
      { claimIds: ["c-9"] }
    )
    expect(undo).toEqual([
      { kind: "place", sectionIds: ["s-4"], target: { kind: "none" } },
      { kind: "reject-claims", claimIds: ["c-9"] },
    ])
  })

  it("undoes a pipeline's sections: the removed come back, the added go home", () => {
    const undo = inverseOf(
      testNetwork(),
      { kind: "members", pipelineId: "p-1", add: ["s-3"], remove: ["s-1"] },
      { claimIds: [] }
    )
    expect(undo).toEqual([
      {
        kind: "place",
        sectionIds: ["s-3"],
        target: { kind: "pipeline", pipelineId: "p-2" },
      },
      {
        kind: "place",
        sectionIds: ["s-1"],
        target: { kind: "pipeline", pipelineId: "p-1" },
      },
    ])
  })

  it("rejects the claims an Edit pipeline wrote, and undoes no decision", () => {
    const network = testNetwork()
    expect(
      inverseOf(
        network,
        { kind: "edit-pipeline", pipelineId: "p-1", edits: [], note: "" },
        { claimIds: ["c-1", "c-2"] }
      )
    ).toEqual([{ kind: "reject-claims", claimIds: ["c-1", "c-2"] }])
    expect(
      inverseOf(
        network,
        { kind: "decide-pipeline", pipelineId: "p-3", verdict: "confirm" },
        { claimIds: [] }
      )
    ).toEqual([])
  })
})
