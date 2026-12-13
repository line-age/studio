import { act, renderHook } from "@testing-library/react"
import { createElement, Suspense, type ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { useDetails } from "@/data/detail-store"
import { parseNetwork, type Network } from "@/data/schema"

import sample from "../../../../public/fixtures/sample.json"
import { useSave } from "../editing/use-save-change"
import { useSaveSectionEdits } from "../panels/section-edits"
import { StudioDataProvider, useStudioData } from "../studio-data"

/*
 * Freezes what each change a person makes does through the data provider,
 * with no screen: on the sample, what the network becomes and what its Undo
 * puts back; on store (its answers invented), what is sent. The saving hooks
 * are driven as the modals and the Edit window drive them. Expected values
 * are literals seen before the redesign.
 */

/** The toasts a save raised, each with its words and its Undo, if any. */
const toasts = vi.hoisted(
  () => [] as { kind: string; words: string; undo?: () => void }[]
)
vi.mock("sonner", () => ({
  toast: Object.assign(
    (words: string) => toasts.push({ kind: "plain", words }),
    {
      success: (
        words: string,
        options?: { action?: { onClick: () => void } }
      ) =>
        toasts.push({ kind: "success", words, undo: options?.action?.onClick }),
      error: (words: string) => toasts.push({ kind: "error", words }),
    }
  ),
}))

const fresh = () => parseNetwork(sample)

interface Hooks {
  data: ReturnType<typeof useStudioData>
  save: ReturnType<typeof useSave>
  edits: ReturnType<typeof useSaveSectionEdits>
}

/**
 * The data provider and the saving hooks, on `network`. `shown` is what the
 * provider is handed now: a test sets it and calls `rerender` to stand for
 * store being read again.
 */
async function provider(
  network: Network,
  source: "fixture" | "store" = "fixture"
) {
  const held = { shown: network }
  const reload = vi.fn(async () => true)
  const onSaved = vi.fn()
  const promises = new Map<Network, Promise<Network>>()
  const promiseOf = (n: Network) => {
    if (!promises.has(n)) promises.set(n, Promise.resolve(n))
    return promises.get(n)!
  }
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(
      Suspense,
      { fallback: null },
      createElement(StudioDataProvider, {
        network: promiseOf(held.shown),
        source,
        reload,
        children,
      })
    )
  let hook!: ReturnType<typeof renderHook<Hooks, unknown>>
  await act(async () => {
    hook = renderHook(
      (): Hooks => ({
        data: useStudioData(),
        save: useSave(onSaved),
        edits: useSaveSectionEdits(),
      }),
      { wrapper }
    )
  })
  return {
    hook,
    reload,
    onSaved,
    now: () => hook.result.current,
    network: () => hook.result.current.data.network,
    /** Store read again: the provider is handed this network. */
    readAgain: async (next: Network) => {
      held.shown = next
      await act(async () => hook.rerender())
    },
  }
}

const sectionOf = (network: Network, id: string) =>
  network.sections.find((s) => s.id === id)!
const placeOf = (network: Network, ids: string[]) =>
  ids.map((id) => [id, sectionOf(network, id).pipelineId])
const claimOf = (network: Network, id: string, attribute: string) =>
  sectionOf(network, id).claims?.find((c) => c.attribute === attribute)

beforeEach(() => {
  toasts.length = 0
  vi.useFakeTimers({ toFake: ["Date"] })
  vi.setSystemTime(new Date("2026-12-01T10:00:00Z"))
  useDetails.setState(useDetails.getInitialState(), true)
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

/** Saves through a modal's hook, then presses the toast's Undo. */
async function saveThenUndo(
  p: Awaited<ReturnType<typeof provider>>,
  ...args: Parameters<Hooks["save"]["save"]>
) {
  await act(async () => p.now().save.save(...args))
  const after = p.network()
  const toast = toasts.at(-1)!
  await act(async () => {
    toast.undo?.()
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
  return { after, toast }
}

describe("on the sample, through a modal's save", () => {
  it("makes a pipeline of three sections, and its Undo removes the pipeline", async () => {
    const p = await provider(fresh())
    const { after, toast } = await saveThenUndo(
      p,
      {
        kind: "place",
        sectionIds: ["s-0900", "s-0901", "s-0903"],
        target: { kind: "new", name: "Fork line" },
      },
      "k-make",
      "Made Fork line from 3 sections."
    )
    const made = after.pipelines.at(-1)!
    expect([made.id, made.name, made.claims.map((c) => c.value)]).toEqual([
      "new-k-make",
      "Fork line",
      ["Fork line"],
    ])
    expect(made.claims[0].citations).toEqual([{ source: "Studio edit" }])
    expect(placeOf(after, ["s-0900", "s-0901", "s-0903"])).toEqual([
      ["s-0900", "new-k-make"],
      ["s-0901", "new-k-make"],
      ["s-0903", "new-k-make"],
    ])
    // Its proposal into another pipeline stays.
    expect(sectionOf(after, "s-0900").proposedMemberships).toEqual([
      { id: "pm-001", pipelineId: "p-031", score: 0.92, proposer: "stitch" },
    ])
    expect(toast.words).toBe("Made Fork line from 3 sections.")
    expect(p.onSaved).toHaveBeenCalledTimes(1)
    expect(p.network().pipelines.map((x) => x.id)).not.toContain("new-k-make")
    expect(placeOf(p.network(), ["s-0900", "s-0901", "s-0903"])).toEqual([
      ["s-0900", null],
      ["s-0901", null],
      ["s-0903", null],
    ])
    expect(toasts.at(-1)!.words).toBe("Undone: Made Fork line from 3 sections.")
  })

  it("makes a pipeline with no name when none is given", async () => {
    const p = await provider(fresh())
    await act(async () =>
      p
        .now()
        .save.save(
          { kind: "place", sectionIds: ["s-0903"], target: { kind: "new" } },
          "k-bare",
          "Made a pipeline."
        )
    )
    const made = p.network().pipelines.at(-1)!
    expect([made.id, made.name, made.claims]).toEqual(["new-k-bare", null, []])
  })

  it("adds a section to a pipeline, and its Undo takes it out again", async () => {
    const p = await provider(fresh())
    const { after } = await saveThenUndo(
      p,
      {
        kind: "place",
        sectionIds: ["s-0903"],
        target: { kind: "pipeline", pipelineId: "p-015" },
      },
      "k-add",
      "Added 1 section."
    )
    expect(placeOf(after, ["s-0903"])).toEqual([["s-0903", "p-015"]])
    expect(placeOf(p.network(), ["s-0903"])).toEqual([["s-0903", null]])
  })

  it("answers a section's proposal into the pipeline it is added to", async () => {
    const p = await provider(fresh())
    await act(async () =>
      p.now().save.save(
        {
          kind: "place",
          sectionIds: ["s-0900"],
          target: { kind: "pipeline", pipelineId: "p-031" },
        },
        "k-add",
        "Added 1 section."
      )
    )
    expect(sectionOf(p.network(), "s-0900")).toMatchObject({
      pipelineId: "p-031",
      proposedMemberships: [],
    })
  })

  it("moves a section to another pipeline, and its Undo moves it back", async () => {
    const p = await provider(fresh())
    const { after } = await saveThenUndo(
      p,
      {
        kind: "place",
        sectionIds: ["s-0145"],
        target: { kind: "pipeline", pipelineId: "p-016" },
      },
      "k-move",
      "Moved 1 section."
    )
    expect(placeOf(after, ["s-0145"])).toEqual([["s-0145", "p-016"]])
    expect(placeOf(p.network(), ["s-0145"])).toEqual([["s-0145", "p-012"]])
  })

  it("removes a section from its pipeline, and its Undo puts it back", async () => {
    const p = await provider(fresh())
    const { after } = await saveThenUndo(
      p,
      { kind: "place", sectionIds: ["s-0145"], target: { kind: "none" } },
      "k-remove",
      "Removed 1 section."
    )
    expect(placeOf(after, ["s-0145"])).toEqual([["s-0145", null]])
    expect(placeOf(p.network(), ["s-0145"])).toEqual([["s-0145", "p-012"]])
  })

  it("adds and removes a pipeline's sections in one save, and its Undo puts both back", async () => {
    const p = await provider(fresh())
    const { after } = await saveThenUndo(
      p,
      {
        kind: "members",
        pipelineId: "p-015",
        add: ["s-0905"],
        remove: ["s-0159"],
      },
      "k-members",
      "Saved the sections of Wexley lateral."
    )
    expect(placeOf(after, ["s-0905", "s-0159", "s-0160"])).toEqual([
      ["s-0905", "p-015"],
      ["s-0159", null],
      ["s-0160", "p-015"],
    ])
    expect(placeOf(p.network(), ["s-0905", "s-0159", "s-0160"])).toEqual([
      ["s-0905", null],
      ["s-0159", "p-015"],
      ["s-0160", "p-015"],
    ])
  })

  it("edits a pipeline's own claims, and its Undo puts them back", async () => {
    const p = await provider(fresh())
    const { after } = await saveThenUndo(
      p,
      {
        kind: "edit-pipeline",
        pipelineId: "p-013",
        edits: [
          { attribute: "Name", value: " Tolland main " },
          { attribute: "Owner", value: "Tolland Gas Co." },
        ],
        note: "from the 1937 review",
      },
      "k-pipeline",
      "Updated Name and Owner on Tolland main."
    )
    const edited = after.pipelines.find((x) => x.id === "p-013")!
    expect(edited.name).toBe("Tolland main")
    expect(edited.claims).toEqual([
      {
        attribute: "Name",
        value: "Tolland main",
        citations: [{ source: "Studio edit", quote: "from the 1937 review" }],
        proposals: [],
        madeAt: "2026-12-01",
      },
      {
        attribute: "Owner",
        value: "Tolland Gas Co.",
        citations: [{ source: "Studio edit", quote: "from the 1937 review" }],
        proposals: [],
        madeAt: "2026-12-01",
      },
    ])
    const back = p.network().pipelines.find((x) => x.id === "p-013")!
    expect([back.name, back.claims.map((c) => [c.attribute, c.value])]).toEqual(
      ["Tolland", [["Name", "Tolland"]]]
    )
  })

  it("keeps the modal's reason when a save fails, and closes nothing", async () => {
    const p = await provider(fresh(), "store")
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json(
          { detail: "that link is already confirmed" },
          { status: 409 }
        )
      )
    )
    await act(async () =>
      p
        .now()
        .save.save(
          { kind: "place", sectionIds: ["s-0903"], target: { kind: "new" } },
          "k-fail",
          "Made a pipeline."
        )
    )
    expect(p.onSaved).not.toHaveBeenCalled()
    expect(p.now().save.saving).toBe(false)
    expect(p.now().save.failure).toEqual({
      title: "Couldn't save. Nothing was changed.",
      reason:
        "Someone has already decided this. that link is already confirmed",
    })
    expect(toasts).toEqual([])
    act(() => p.now().save.clearFailure())
    expect(p.now().save.failure).toBeNull()
  })
})

describe("on the sample, through the Edit window's save", () => {
  it("sets a value on selected sections, and its Undo puts the network back", async () => {
    const p = await provider(fresh())
    const before = p.network()
    let result!: Awaited<ReturnType<Hooks["edits"]>>
    await act(async () => {
      result = await p
        .now()
        .edits(
          ["s-0142", "s-0148"],
          [{ attribute: "Diameter", value: "10 in" }],
          "read off the map"
        )
    })
    expect(result.replaced).toEqual([])
    for (const id of ["s-0142", "s-0148"]) {
      expect(claimOf(p.network(), id, "Diameter")).toEqual({
        attribute: "Diameter",
        value: "10 in",
        citations: [{ source: "Studio edit", quote: "read off the map" }],
        proposals: [],
        madeAt: "2026-12-01",
      })
    }
    await act(async () => result.undo!())
    expect(p.network()).toBe(before)
  })

  it("adds a value beside a cited one on two sections, with an Undo", async () => {
    const p = await provider(fresh())
    let result!: Awaited<ReturnType<Hooks["edits"]>>
    await act(async () => {
      result = await p
        .now()
        .edits(
          ["s-0145", "s-0150"],
          [{ attribute: "Diameter", value: "10 in" }],
          ""
        )
    })
    expect(result.replaced).toEqual([])
    expect(result.undo).toBeTypeOf("function")
    // Several sections: what each held is not kept as replaced.
    expect(claimOf(p.network(), "s-0150", "Diameter")).toEqual({
      attribute: "Diameter",
      value: "10 in",
      citations: [{ source: "Studio edit" }],
      proposals: [],
      madeAt: "2026-12-01",
    })
    await act(async () => result.undo!())
    expect(claimOf(p.network(), "s-0150", "Diameter")?.value).toBe("16 in")
  })

  it("replaces one section's own single accepted value, keeping the old, with no Undo", async () => {
    const p = await provider(fresh())
    let result!: Awaited<ReturnType<Hooks["edits"]>>
    await act(async () => {
      result = await p
        .now()
        .edits(["s-0140"], [{ attribute: "Diameter", value: "14 in" }], "")
    })
    expect(result).toEqual({
      replaced: [{ attribute: "Diameter", from: "12 in", to: "14 in" }],
    })
    expect(claimOf(p.network(), "s-0140", "Diameter")).toEqual({
      attribute: "Diameter",
      value: "14 in",
      citations: [{ source: "Studio edit" }],
      proposals: [],
      madeAt: "2026-12-01",
      replaced: ["12 in"],
    })
  })

  it("offers an Undo when one section's value is set to what it already is", async () => {
    const p = await provider(fresh())
    let result!: Awaited<ReturnType<Hooks["edits"]>>
    await act(async () => {
      result = await p
        .now()
        .edits(["s-0140"], [{ attribute: "Diameter", value: "12 in" }], "")
    })
    expect(result.replaced).toEqual([])
    expect(result.undo).toBeTypeOf("function")
  })

  it("saves one section's build date as in operation from that year, with an Undo", async () => {
    const p = await provider(fresh())
    let result!: Awaited<ReturnType<Hooks["edits"]>>
    await act(async () => {
      result = await p
        .now()
        .edits(["s-0150"], [{ attribute: "Build date", value: "1931" }], "")
    })
    expect(result.replaced).toEqual([])
    expect(result.undo).toBeTypeOf("function")
    expect(claimOf(p.network(), "s-0150", "Status")).toEqual({
      attribute: "Status",
      value: "operational",
      valid: "1931",
      citations: [{ source: "Studio edit" }],
      proposals: [],
      madeAt: "2026-12-01",
    })
  })
})

/** Store, invented: each bundle's claims and citations get ids by place. */
function storeAnswers() {
  const sent: [string, unknown][] = []
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as {
        claims?: unknown[]
        citations?: unknown[]
      }
      sent.push([url, body])
      if (!url.endsWith("/bundles"))
        return Response.json({ replaced_by_claim_id: 777 })
      const ids: Record<string, number> = {}
      body.claims?.forEach((_, i) => (ids[`claim-${i}`] = 501 + i))
      body.citations?.forEach((_, i) => (ids[`citation-${i}`] = 601 + i))
      return Response.json({ ids })
    })
  )
  return sent
}

const STUDIO_SOURCE = {
  ref: "studio-edit-source",
  kind: "dataset",
  title: "Studio edit",
  external_key: { system: "studio", key: "studio-edit-source" },
}

describe("on store, what is sent", () => {
  it("sends Make pipeline of three sections as one bundle, then reads again", async () => {
    const sent = storeAnswers()
    const p = await provider(fresh(), "store")
    await act(async () => {
      await p.now().data.undoable(
        {
          kind: "place",
          sectionIds: ["s-0900", "s-0901", "s-0903"],
          target: { kind: "new", name: "Fork line" },
        },
        "k-make"
      )
    })
    expect(sent).toEqual([
      [
        "/store/bundles",
        {
          sources: [STUDIO_SOURCE],
          citations: [{ ref: "citation-0", source: "studio-edit-source" }],
          claims: [
            {
              ref: "claim-0",
              feature: "line",
              attribute: "name",
              citations: [{ citation: "citation-0", role: "confirms" }],
              value_text: "Fork line",
            },
          ],
          features: [
            {
              ref: "line",
              kind: "line",
              network: "gas",
              external_key: { system: "studio", key: "k-make:line" },
            },
          ],
          links: ["s-0900", "s-0901", "s-0903"].map((id, i) => ({
            ref: `member-${i}`,
            from: id,
            to: "line",
            relation: "part_of",
            status: "confirmed",
            external_key: { system: "studio", key: `k-make:${id}` },
          })),
        },
      ],
    ])
    expect(p.reload).toHaveBeenCalledTimes(1)
    // Nothing changes in memory: what shows is what store is read as.
    expect(placeOf(p.network(), ["s-0900"])).toEqual([["s-0900", null]])
  })

  it("undoes Make pipeline by rejecting the memberships and the name it wrote", async () => {
    const sent = storeAnswers()
    const before = fresh()
    const p = await provider(before, "store")
    let undo!: () => Promise<void>
    await act(async () => {
      undo = await p.now().data.undoable(
        {
          kind: "place",
          sectionIds: ["s-0900", "s-0903"],
          target: { kind: "new", name: "Fork line" },
        },
        "k-make"
      )
    })
    // Store read again: the two sections are in the new line.
    await p.readAgain(
      parseNetwork({
        ...before,
        pipelines: [
          ...before.pipelines,
          { id: "line-9", code: "P-0009", name: "Fork line", claims: [] },
        ],
        sections: before.sections.map((s) =>
          s.id === "s-0900" || s.id === "s-0903"
            ? { ...s, pipelineId: "line-9", membershipId: `m-${s.id}` }
            : s
        ),
      })
    )
    sent.length = 0
    await act(async () => undo())
    expect(sent.map(([url]) => url)).toEqual([
      "/store/bundles",
      "/store/claims/501/reviews",
    ])
    expect(sent[0][1]).toEqual({
      reviews: [
        { link: "m-s-0900", verdict: "reject" },
        { link: "m-s-0903", verdict: "reject" },
      ],
    })
    expect(sent[1][1]).toEqual({ verdict: "reject" })
    expect(p.reload).toHaveBeenCalledTimes(2)
  })

  it("sends a move as the old membership rejected and the new one confirmed", async () => {
    const sent = storeAnswers()
    const network = fresh()
    const p = await provider(
      parseNetwork({
        ...network,
        sections: network.sections.map((s) =>
          s.id === "s-0145" ? { ...s, membershipId: "m-145" } : s
        ),
      }),
      "store"
    )
    await act(async () => {
      await p.now().data.change(
        {
          kind: "place",
          sectionIds: ["s-0145"],
          target: { kind: "pipeline", pipelineId: "p-016" },
        },
        "k-move"
      )
    })
    expect(sent).toEqual([
      [
        "/store/bundles",
        {
          reviews: [{ link: "m-145", verdict: "reject" }],
          links: [
            {
              ref: "member-0",
              from: "s-0145",
              to: "p-016",
              relation: "part_of",
              status: "confirmed",
              external_key: { system: "studio", key: "k-move:s-0145" },
            },
          ],
        },
      ],
    ])
  })

  it("refuses to move a section in a pipeline that has no membership id, sending nothing", async () => {
    const sent = storeAnswers()
    const p = await provider(fresh(), "store")
    await expect(
      act(async () => {
        await p
          .now()
          .data.change(
            { kind: "place", sectionIds: ["s-0145"], target: { kind: "none" } },
            "k-remove"
          )
      })
    ).rejects.toThrow(
      "This membership has no id in store, so it cannot be changed here."
    )
    expect(sent).toEqual([])
  })

  it("sends a value set on two sections as one bundle, and its Undo rejects each claim", async () => {
    vi.stubEnv("VITE_DATA_SOURCE", "store")
    const sent = storeAnswers()
    const p = await provider(fresh(), "store")
    let result!: Awaited<ReturnType<Hooks["edits"]>>
    await act(async () => {
      result = await p
        .now()
        .edits(
          ["s-0142", "s-0148"],
          [{ attribute: "Diameter", value: "10 in" }],
          "read off the map",
          "k-edit"
        )
    })
    expect(sent).toEqual([
      [
        "/store/bundles",
        {
          sources: [STUDIO_SOURCE],
          citations: ["s-0142", "s-0148"].map((id, i) => ({
            ref: `citation-${i}`,
            source: "studio-edit-source",
            quote: "read off the map",
            external_key: {
              system: "studio",
              key: `k-edit:citation:${id}:diameter`,
            },
          })),
          claims: ["s-0142", "s-0148"].map((id, i) => ({
            ref: `claim-${i}`,
            external_key: {
              system: "studio",
              key: `k-edit:claim:${id}:diameter`,
            },
            feature: id,
            attribute: "diameter",
            citations: [{ citation: `citation-${i}`, role: "confirms" }],
            value_num: 10,
            value_unit: "in",
          })),
        },
      ],
    ])
    expect(result.replaced).toEqual([])
    expect(p.reload).toHaveBeenCalledTimes(1)
    sent.length = 0
    await act(async () => result.undo!())
    expect(sent).toEqual([
      ["/store/claims/501/reviews", { verdict: "reject" }],
      ["/store/claims/502/reviews", { verdict: "reject" }],
    ])
    expect(p.reload).toHaveBeenCalledTimes(2)
  })

  it("sends one section's single accepted value as store's correction, with no Undo", async () => {
    vi.stubEnv("VITE_DATA_SOURCE", "store")
    const sent = storeAnswers()
    const p = await provider(fresh(), "store")
    let result!: Awaited<ReturnType<Hooks["edits"]>>
    await act(async () => {
      result = await p
        .now()
        .edits(
          ["s-0140"],
          [{ attribute: "Diameter", value: "14 in" }],
          "",
          "k-fix"
        )
    })
    expect(sent).toEqual([
      [
        "/store/bundles",
        {
          sources: [STUDIO_SOURCE],
          citations: [
            {
              ref: "citation-0",
              source: "studio-edit-source",
              external_key: {
                system: "studio",
                key: "k-fix:correct:c-s-0140-diameter",
              },
            },
          ],
        },
      ],
      [
        "/store/claims/c-s-0140-diameter/reviews",
        {
          verdict: "correct",
          replacement: {
            value_num: 14,
            value_unit: "in",
            citations: [{ citation: "601", role: "confirms" }],
          },
        },
      ],
    ])
    expect(result).toEqual({
      replaced: [{ attribute: "Diameter", from: "12 in", to: "14 in" }],
    })
    // What shows is what store is read as, not an edit in memory.
    expect(claimOf(p.network(), "s-0140", "Diameter")?.value).toBe("12 in")
  })

  it("refuses to clear a value on store, sending nothing", async () => {
    vi.stubEnv("VITE_DATA_SOURCE", "store")
    const sent = storeAnswers()
    const p = await provider(fresh(), "store")
    await expect(
      act(async () => {
        await p
          .now()
          .edits(["s-0140"], [{ attribute: "Diameter", value: null }], "")
      })
    ).rejects.toThrow("Studio cannot clear Diameter on the store yet.")
    expect(sent).toEqual([])
  })

  it("sends nothing for a fact store keeps no claim for, and offers no Undo", async () => {
    vi.stubEnv("VITE_DATA_SOURCE", "store")
    const sent = storeAnswers()
    const p = await provider(fresh(), "store")
    let result!: Awaited<ReturnType<Hooks["edits"]>>
    await act(async () => {
      result = await p
        .now()
        .edits(["s-0140"], [{ attribute: "First seen", value: "1929" }], "")
    })
    expect(sent).toEqual([])
    expect(result).toEqual({ replaced: [] })
    expect(p.reload).toHaveBeenCalledTimes(1)
  })
})
