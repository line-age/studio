import { afterEach, describe, expect, it, vi } from "vitest"

import {
  correctOnStore,
  persistableEdits,
  saveEditsToStore,
  typedError,
} from "./write-edits"

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  })

afterEach(() => vi.unstubAllGlobals())

describe("persistableEdits", () => {
  it("keeps only the attributes store has a claim key for", () => {
    const edits = [
      { sectionId: "s-1", attribute: "Diameter", value: "12 in" },
      { sectionId: "s-1", attribute: "First seen", value: "1931" },
    ]
    expect(persistableEdits(edits)).toEqual([edits[0]])
  })
})

describe("typedError", () => {
  it("checks a typed value by store's rules, and only where store keeps the claim", () => {
    expect(typedError("Diameter", "12 in")).toBeUndefined()
    expect(typedError("Diameter", "12")).toBe("Give the unit: in or mm.")
    expect(typedError("First seen", "whenever")).toBeUndefined()
    expect(typedError("Diameter", "  ")).toBeUndefined()
  })
})

describe("saveEditsToStore", () => {
  it("writes one claim per section per writable attribute, citing a Studio edit source", async () => {
    const fetchMock = vi.fn<
      (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>
    >(() => Promise.resolve(json({ ids: {}, created: {} })))
    vi.stubGlobal("fetch", fetchMock)
    await saveEditsToStore(
      [
        { sectionId: "s-1", attribute: "Diameter", value: "12 in" },
        { sectionId: "s-2", attribute: "Diameter", value: "12 in" },
      ],
      "Checked against the 1931 sheet"
    )
    const body = JSON.parse(fetchMock.mock.calls[0][1]!.body as string)
    expect(body.sources).toEqual([
      {
        ref: "studio-edit-source",
        kind: "dataset",
        title: "Studio edit",
        external_key: { system: "studio", key: "studio-edit-source" },
      },
    ])
    expect(body.citations).toHaveLength(2)
    expect(body.citations[0]).toMatchObject({
      source: "studio-edit-source",
      quote: "Checked against the 1931 sheet",
    })
    expect(body.claims).toEqual([
      expect.objectContaining({
        feature: "s-1",
        attribute: "diameter",
        value_num: 12,
        value_unit: "in",
      }),
      expect.objectContaining({
        feature: "s-2",
        attribute: "diameter",
        value_num: 12,
        value_unit: "in",
      }),
    ])
  })

  it("saves a Build date as status operational from the year typed", async () => {
    const fetchMock = vi.fn<
      (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>
    >(() => Promise.resolve(json({ ids: {}, created: {} })))
    vi.stubGlobal("fetch", fetchMock)
    await saveEditsToStore(
      [{ sectionId: "s-1", attribute: "Build date", value: "June 1934" }],
      ""
    )
    const body = JSON.parse(fetchMock.mock.calls[0][1]!.body as string)
    expect(body.claims).toEqual([
      expect.objectContaining({
        feature: "s-1",
        attribute: "status",
        value_text: "operational",
        valid_edtf: "1934",
      }),
    ])
  })

  it("refuses a Build date with no year, and sends nothing", async () => {
    const fetchMock = vi.fn(() => Promise.resolve(json({})))
    vi.stubGlobal("fetch", fetchMock)
    await expect(
      saveEditsToStore(
        [{ sectionId: "s-1", attribute: "Build date", value: "early" }],
        ""
      )
    ).rejects.toThrow("give a year")
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("writes nothing when every edited attribute is local to Studio only", async () => {
    const fetchMock = vi.fn(() => Promise.resolve(json({})))
    vi.stubGlobal("fetch", fetchMock)
    await saveEditsToStore(
      [{ sectionId: "s-1", attribute: "First seen", value: "1931" }],
      ""
    )
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("never writes Geometry as typed text, nor a Status that is not store's word", async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal("fetch", fetchMock)
    await saveEditsToStore(
      [{ sectionId: "s-1", attribute: "Geometry", value: "Traced line" }],
      ""
    )
    await expect(
      saveEditsToStore(
        [{ sectionId: "s-1", attribute: "Status", value: "Shown by 1932" }],
        ""
      )
    ).rejects.toThrow("Nothing was changed.")
    expect(typedError("Status", "Shown by 1932")).toMatch(/^Pick one of: /)
    expect(typedError("Status", "decommissioned")).toBeUndefined()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("writes a picked Status with the period it holds from, and with none when no year is given", async () => {
    const fetchMock = vi.fn<typeof fetch>(() =>
      Promise.resolve(json({ claims: [] }))
    )
    vi.stubGlobal("fetch", fetchMock)
    await saveEditsToStore(
      [
        {
          sectionId: "s-1",
          attribute: "Status",
          value: "decommissioned",
          valid: "1999/..",
        },
        { sectionId: "s-2", attribute: "Status", value: "proposed" },
      ],
      ""
    )
    const { claims } = JSON.parse(String(fetchMock.mock.calls[0][1]?.body))
    expect(claims[0]).toMatchObject({
      attribute: "status",
      value_text: "decommissioned",
      valid_edtf: "1999/..",
    })
    expect(claims[1]).toMatchObject({ value_text: "proposed" })
    expect(claims[1]).not.toHaveProperty("valid_edtf")
  })

  it("refuses a diameter that is not a number instead of saving nothing quietly", async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal("fetch", fetchMock)
    await expect(
      saveEditsToStore(
        [{ sectionId: "s-1", attribute: "Diameter", value: "about 12" }],
        ""
      )
    ).rejects.toThrow(
      'Diameter "about 12": Give a number and a unit, like 12 in. Nothing was changed.'
    )
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("says why store refused, in its own words", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() =>
        Promise.resolve(
          json({ detail: "diameter needs a unit store knows" }, 422)
        )
      )
    )
    await expect(
      saveEditsToStore(
        [{ sectionId: "s-1", attribute: "Diameter", value: "12 in" }],
        ""
      )
    ).rejects.toMatchObject({
      kind: "invalid",
      message:
        "Couldn't save. Nothing was changed. The change was not accepted.",
      detail: "diameter needs a unit store knows",
    })
  })
})

describe("an edit sent with its action's key", () => {
  it("keys every new citation and claim, so the same press sent twice makes nothing twice", async () => {
    const { editsBundle } = await import("./write-edits")
    const edit = {
      feature: "s-1",
      key: "diameter",
      label: "Diameter",
      value: "12 in",
    }
    const keyed = editsBundle([edit], "", "press-1")
    expect(keyed.claims[0].external_key).toEqual({
      system: "studio",
      key: "press-1:claim:s-1:diameter",
    })
    expect(keyed.citations[0].external_key).toEqual({
      system: "studio",
      key: "press-1:citation:s-1:diameter",
    })
    expect(editsBundle([edit], "", "press-1")).toEqual(keyed)
    expect(editsBundle([edit], "").claims[0].external_key).toBeUndefined()
  })
})

describe("correctOnStore", () => {
  it("writes a Studio edit citation, then corrects the claim with the typed value", async () => {
    const fetchMock = vi.fn<
      (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>
    >((input) =>
      Promise.resolve(
        String(input).endsWith("/bundles")
          ? json({ ids: { "citation-0": "cit-1" }, created: {} })
          : json({ review_id: "r-1", replaced_by_claim_id: "claim-2" })
      )
    )
    vi.stubGlobal("fetch", fetchMock)
    const id = await correctOnStore(
      "claim-1",
      { sectionId: "s-1", attribute: "Diameter", value: "16 in" },
      "Read off the 1937 sheet"
    )
    expect(id).toBe("claim-2")
    const [bundle, review] = fetchMock.mock.calls
    expect(JSON.parse(bundle[1]!.body as string).claims ?? []).toEqual([])
    expect(String(review[0])).toContain("/claims/claim-1/reviews")
    expect(JSON.parse(review[1]!.body as string)).toEqual({
      verdict: "correct",
      note: "Read off the 1937 sheet",
      replacement: {
        value_num: 16,
        value_unit: "in",
        citations: [{ citation: "cit-1", role: "confirms" }],
      },
    })
  })

  it("refuses a value the rules refuse, and sends nothing", async () => {
    const fetchMock = vi.fn(() => Promise.resolve(json({})))
    vi.stubGlobal("fetch", fetchMock)
    await expect(
      correctOnStore(
        "claim-1",
        { sectionId: "s-1", attribute: "Diameter", value: "wide" },
        ""
      )
    ).rejects.toThrow("Nothing was changed.")
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
