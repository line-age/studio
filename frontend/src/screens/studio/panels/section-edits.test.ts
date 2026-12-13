import { describe, expect, it } from "vitest"

import { lookupIn } from "@/data/detail-store"
import { factFeatures, factNetwork } from "@/test/fact-payloads"
import { testNetwork } from "@/test/network"

import { claimToReplace, editStart, savedWords } from "./section-edits"

const details = lookupIn({ entries: {}, generation: 0 })

describe("claimToReplace", () => {
  it("replaces a fact with exactly one accepted value of the section's own", () => {
    const [alder] = testNetwork().sections
    expect(claimToReplace(alder, "Diameter", details)).toMatchObject({
      value: "12 in",
    })
  })

  it("adds when the fact has two accepted values", () => {
    const [ash] = factNetwork().sections
    expect(claimToReplace(ash, "Diameter", details)).toBeNull()
  })

  it("names store's claim when one accepted value is behind the row", () => {
    const features = factFeatures()
    features[0].claims = features[0].claims.filter((c) => c.id !== "d-hand")
    const [ash] = factNetwork(features).sections
    expect(claimToReplace(ash, "Diameter", details)).toEqual({
      id: "d-cite",
      value: "10 in",
    })
  })

  it("adds for Build date, a value read from the pipeline, owners, and Unknown", () => {
    const [alder, birch] = testNetwork().sections
    expect(claimToReplace(alder, "Build date", details)).toBeNull()
    expect(claimToReplace(alder, "Owner", details)).toBeNull()
    expect(claimToReplace(birch, "Diameter", details)).toBeNull()
  })
})

describe("savedWords", () => {
  it("says what was replaced and that the earlier value is kept", () => {
    expect(
      savedWords("Updated Diameter on 1 section.", [
        { attribute: "Diameter", from: "12 in", to: "16 in" },
      ])
    ).toBe("Replaced 12 in with 16 in. The earlier value is kept.")
    expect(savedWords("Updated Diameter on 2 sections.", [])).toBe(
      "Updated Diameter on 2 sections."
    )
  })
})

describe("editStart", () => {
  it("opens a fact with several values empty, for one more", () => {
    expect(editStart("Owner", "Alder Gas Co., Birch Pipe Co.")).toBe("")
  })

  it("opens a one-at-a-time fact on its value", () => {
    expect(editStart("Diameter", "12 in")).toBe("12 in")
    expect(editStart("Diameter", null)).toBe("")
  })
})
