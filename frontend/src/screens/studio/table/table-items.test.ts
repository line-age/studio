import { describe, expect, it } from "vitest"

import { testNetwork } from "@/test/network"

import { flatItems, groupedItems, type SectionGroup } from "./table-items"

const [a, b, c, d, e] = testNetwork().sections

const groups: SectionGroup[] = [
  {
    id: "late",
    place: { id: "late", label: "1937", order: 1937 },
    sections: [c, d],
  },
  { id: "unknown", place: null, sections: [e] },
  {
    id: "early",
    place: { id: "early", label: "1931", order: 1931 },
    sections: [a, b],
  },
]

const shape = (items: ReturnType<typeof groupedItems>) =>
  items.map((item) =>
    item.kind === "section"
      ? `${item.index} ${item.section.id}`
      : item.kind === "group"
        ? `group ${item.label} ${item.count}${item.open ? "" : " folded"}`
        : `more ${item.more}`
  )

describe("the table's items", () => {
  it("numbers a flat list from one", () => {
    expect(
      flatItems([c, a]).map((i) => i.kind === "section" && i.index)
    ).toEqual([1, 2])
  })

  it("puts groups in their order, Unknown last, and numbers on across them", () => {
    expect(shape(groupedItems(groups, new Set(), new Set()))).toEqual([
      "group 1931 2",
      "1 s-1",
      "2 s-2",
      "group 1937 2",
      "3 s-3",
      "4 s-4",
      "group Unknown 1",
      "5 s-5",
    ])
  })

  it("keeps a folded group's head and leaves its rows out of the numbers", () => {
    expect(shape(groupedItems(groups, new Set(["early"]), new Set()))).toEqual([
      "group 1931 2 folded",
      "group 1937 2",
      "1 s-3",
      "2 s-4",
      "group Unknown 1",
      "3 s-5",
    ])
  })

  it("shows three of a group, then how many more, and all once opened", () => {
    const big: SectionGroup[] = [
      { id: "all", place: null, sections: [a, b, c, d, e] },
    ]
    expect(shape(groupedItems(big, new Set(), new Set()))).toEqual([
      "group Unknown 5",
      "1 s-1",
      "2 s-2",
      "3 s-3",
      "more 2",
    ])
    expect(shape(groupedItems(big, new Set(), new Set(["all"])))).toHaveLength(
      6
    )
  })

  it("gives every item its own key", () => {
    const keys = groupedItems(groups, new Set(), new Set()).map((i) => i.key)
    expect(new Set(keys).size).toBe(keys.length)
  })
})
