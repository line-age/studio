import { describe, expect, it } from "vitest"

import { foundOn, leadOn } from "@/test/citation-examples"

import { foundGroups } from "./found-by-search"

describe("what a search found, by fact and value", () => {
  it("is one line for a value spelled two ways, saved from the surest page", () => {
    const [group, ...rest] = foundGroups([
      foundOn({ handle: "F1", value: "Harlow Gas Co.", confidence: 0.65 }),
      foundOn({ handle: "F2", value: "Harlow Gas Company", confidence: 0.8 }),
    ])
    expect(rest).toEqual([])
    expect(group.best?.handle).toBe("F2")
    expect(group.findings.map((f) => f.handle)).toEqual(["F2", "F1"])
  })

  it("keeps values that disagree apart", () => {
    const groups = foundGroups([
      foundOn({ attribute: "diameter", value: "16-inch" }),
      foundOn({ attribute: "diameter", value: "18 in" }),
      foundOn({ attribute: "diameter", value: "18 inches" }),
    ])
    expect(groups.map((g) => g.findings.length)).toEqual([1, 2])
  })

  it("has nothing to save for a lead, or for a value already held", () => {
    const groups = foundGroups([
      leadOn(),
      foundOn({ value: "Orrin Gas Co.", in_store: "accepted" }),
    ])
    expect(groups.map((g) => g.best)).toEqual([undefined, undefined])
  })

  it("says a build date in the words the page gives it", () => {
    const [group] = foundGroups([
      foundOn({ attribute: "built", value: "1950" }),
    ])
    expect([group.label, group.value]).toEqual(["Build date", "in 1950"])
  })
})
