import { describe, expect, it, vi } from "vitest"

import { testNetwork } from "@/test/network"

const source = vi.hoisted(() => ({ value: "fixture" }))
vi.mock("@/data/load-network", async (original) => ({
  ...(await original<typeof import("@/data/load-network")>()),
  dataSource: () => source.value,
}))

const { editableHere } = await import("./footer")

const [alder] = testNetwork().sections

describe("Edit in the fact window", () => {
  it("shows for a fact the Edit window changes", () => {
    source.value = "fixture"
    expect(editableHere(alder, "Diameter")).toBe(true)
  })

  it("hides for a fact the Edit window leaves to the pipeline", () => {
    source.value = "fixture"
    expect(editableHere(alder, "Owner")).toBe(false)
  })

  it("hides on store's data for a fact store cannot take from Studio", () => {
    source.value = "store"
    expect(editableHere(alder, "Diameter")).toBe(true)
    expect(editableHere(alder, "Status")).toBe(false)
  })
})
