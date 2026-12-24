import { describe, expect, it } from "vitest"

import sample from "../../../../public/fixtures/sample.json"
import { ownDetail } from "@/data/detail"
import { parseNetwork, type Section } from "@/data/schema"

import { waitingRows } from "./waiting-rows"

/*
 * The rows of the table while "Waiting for review" is on, on the invented
 * sample: s-0142 (Harlow to Brecken) has a Diameter of 12 in that cite
 * proposed.
 */

const network = parseNetwork(sample)
const harlow = network.sections.find((s) => s.id === "s-0142")!

/** s-0142 with a second proposal, an Owner of its own, made on `on`. */
function withOwnerProposal(on: string | undefined): Section {
  const citation = { source: "Plains Gas Review, 1951", locator: "p. 41" }
  const owner = {
    attribute: "Owner",
    value: null,
    citations: [],
    proposals: [{ value: "Harlow Fuel Co.", foundBy: "cite", citation }],
    entries: [
      {
        value: "Harlow Fuel Co.",
        state: "proposed" as const,
        foundBy: "cite",
        ...(on ? { madeAt: on } : {}),
        replaced: [],
        citations: [citation],
      },
    ],
  }
  return {
    ...harlow,
    claims: [...harlow.claims!.filter((c) => c.attribute !== "Owner"), owner],
    values: [
      ...harlow.values.filter((v) => v.attribute !== "Owner"),
      { attribute: "Owner", value: null, proposals: 1 },
    ],
  }
}

describe("waitingRows", () => {
  it("gives one row per claim waiting, with what holds now and who found it", () => {
    expect(waitingRows([harlow], ownDetail)).toEqual([
      expect.objectContaining({
        sectionId: "s-0142",
        section: "Harlow to Brecken",
        attribute: "Diameter",
        now: null,
        proposed: "12 in",
        found: "The Agent",
        source: expect.stringContaining("grid ref. F-7"),
      }),
    ])
  })

  it("gives two rows for two claims waiting on one section, oldest first", () => {
    const rows = waitingRows([withOwnerProposal("2026-12-01")], ownDetail)
    expect(rows.map((r) => r.attribute)).toEqual(["Owner", "Diameter"])
    expect(rows[0]).toMatchObject({
      proposed: "Harlow Fuel Co.",
      source: "Plains Gas Review, 1951, p. 41",
      madeAt: "2026-12-01",
    })
  })

  it("puts a claim with no date after the dated ones", () => {
    const rows = waitingRows([withOwnerProposal(undefined)], ownDetail)
    expect(rows.map((r) => r.attribute)).toEqual(["Diameter", "Owner"])
  })

  it("keeps the sections' order between claims of the same date", () => {
    const first = withOwnerProposal("2026-12-01")
    const second = { ...withOwnerProposal("2026-12-01"), id: "s-x" }
    const rows = waitingRows([first, second], ownDetail)
    expect(rows.map((r) => `${r.sectionId} ${r.attribute}`)).toEqual([
      "s-0142 Owner",
      "s-x Owner",
      "s-0142 Diameter",
      "s-x Diameter",
    ])
  })

  it("gives a row per fact, its value to come, while the detail is read", () => {
    expect(waitingRows([harlow], () => null)).toEqual([
      expect.objectContaining({
        attribute: "Diameter",
        proposed: null,
        source: null,
      }),
    ])
  })

  it("says a section's read failed, so its row can try again", () => {
    expect(
      waitingRows(
        [harlow],
        () => null,
        () => true
      )
    ).toEqual([
      expect.objectContaining({ attribute: "Diameter", failed: true }),
    ])
  })

  it("lists a proposal on a row read from the pipeline: it is the section's own", () => {
    const citation = { source: "Plains Gas Review, 1951" }
    const proposal = { value: "Harlow Fuel Co.", foundBy: "cite", citation }
    const section: Section = {
      ...harlow,
      claims: [
        ...harlow.claims!.filter((c) => c.attribute !== "Owner"),
        {
          attribute: "Owner",
          value: "Calder Valley Gas Co.",
          fromPipeline: true,
          citations: [{ source: "Plains Gas Review, 1936" }],
          proposals: [proposal],
          entries: [
            {
              value: "Calder Valley Gas Co.",
              state: "accepted",
              fromPipeline: "p-012",
              replaced: [],
              citations: [{ source: "Plains Gas Review, 1936" }],
            },
            {
              value: "Harlow Fuel Co.",
              state: "proposed",
              foundBy: "cite",
              replaced: [],
              citations: [citation],
            },
          ],
        },
      ],
      values: [
        ...harlow.values.filter((v) => v.attribute !== "Owner"),
        {
          attribute: "Owner",
          value: "Calder Valley Gas Co.",
          proposals: 1,
          fromPipeline: true,
        },
      ],
    }
    expect(
      waitingRows([section], ownDetail).find((r) => r.attribute === "Owner")
    ).toMatchObject({
      now: "Calder Valley Gas Co.",
      proposed: "Harlow Fuel Co.",
    })
  })

  it("has nothing for a section with no claim waiting", () => {
    const other = network.sections.find((s) => s.id === "s-0140")!
    expect(waitingRows([other], ownDetail)).toEqual([])
  })
})
