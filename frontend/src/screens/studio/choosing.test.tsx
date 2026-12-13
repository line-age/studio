import { act, renderHook } from "@testing-library/react"
import { createElement, Suspense, type ReactNode } from "react"
import { beforeEach, describe, expect, it } from "vitest"

import { sectionMatches, type FilterRow } from "@/data/derive"
import { parseNetwork } from "@/data/schema"

import sample from "../../../public/fixtures/sample.json"
import { StudioDataProvider, useCriteria, useStudioData } from "./studio-data"
import { useStudio, type Chosen } from "./studio-store"
import { applyUrl, toSearchParams, currentView } from "./url-state"

/*
 * What the left list's choice and the filter rows show, on the invented
 * sample (38 sections, 8 pipelines), read through the data provider as the
 * table and the map read it.
 */

const network = () => parseNetwork(sample)

const wrapper = ({ children }: { children: ReactNode }) =>
  createElement(
    Suspense,
    { fallback: null },
    createElement(StudioDataProvider, {
      network: Promise.resolve(network()),
      source: "fixture",
      children,
    })
  )

/** The ids of the sections shown and passing the filters, in order. */
async function shownIds() {
  let hook!: ReturnType<typeof renderHook<string[], unknown>>
  await act(async () => {
    hook = renderHook(
      () => {
        const { scoped } = useStudioData()
        const criteria = useCriteria()
        return scoped
          .flatMap((row) => row.sections)
          .filter((s) => sectionMatches(s, criteria))
          .map((s) => s.id)
      },
      { wrapper }
    )
  })
  const ids = [...hook.result.current]
  hook.unmount()
  return ids.sort()
}

const row = (r: Partial<FilterRow>): FilterRow => ({
  fact: "owner",
  comparison: "any-of",
  values: [],
  low: null,
  high: null,
  inAnyGroup: false,
  from: "person",
  ...r,
})

const choose = (chosen: Chosen) => useStudio.getState().choose(chosen)

beforeEach(() => {
  useStudio.setState(useStudio.getInitialState(), true)
})

describe("the left list's choice", () => {
  it("shows every section on All", async () => {
    expect(await shownIds()).toHaveLength(38)
  })

  it("shows only the sections in no pipeline on Unplaced", async () => {
    choose({ kind: "unplaced" })
    expect(await shownIds()).toEqual([
      "s-0900",
      "s-0901",
      "s-0902",
      "s-0903",
      "s-0905",
    ])
  })

  it("shows one pipeline's sections when a pipeline is chosen", async () => {
    choose({ kind: "pipeline", id: "p-015" })
    expect(await shownIds()).toEqual(["s-0159", "s-0160"])
  })

  it("shows everything for a pipeline the network does not have", async () => {
    choose({ kind: "pipeline", id: "p-gone" })
    expect(await shownIds()).toHaveLength(38)
  })

  it("never changes the selection, whatever is chosen", () => {
    useStudio.getState().select(["s-0140", "s-0159", "s-0900"])
    const before = useStudio.getState().selection
    choose({ kind: "unplaced" })
    choose({ kind: "pipeline", id: "p-012" })
    choose({ kind: "all" })
    expect(useStudio.getState().selection).toBe(before)
  })
})

describe("filter rows", () => {
  const withRows = (...rows: FilterRow[]) => useStudio.getState().setRows(rows)

  it("keeps sections whose pipeline's owner is any of the values", async () => {
    withRows(row({ values: ["Brecken Gas Co."] }))
    expect(await shownIds()).toEqual(["s-0166", "s-0167", "s-0168"])
  })

  it("compares a size by its number: at least 12 in", async () => {
    withRows(row({ fact: "diameter", comparison: "at-least", low: 12 }))
    const ids = await shownIds()
    expect(ids).toHaveLength(12)
  })

  it("narrows by what is Unknown", async () => {
    withRows(row({ fact: "Diameter", comparison: "unknown" }))
    expect(await shownIds()).toHaveLength(11)
  })

  it("passes a section that holds any row of the group", async () => {
    withRows(
      row({ values: ["Brecken Gas Co."], inAnyGroup: true }),
      row({ values: ["Marsh Fork Gathering Co."], inAnyGroup: true })
    )
    expect(await shownIds()).toEqual([
      "s-0161",
      "s-0162",
      "s-0163",
      "s-0164",
      "s-0165",
      "s-0166",
      "s-0167",
      "s-0168",
    ])
  })

  it("applies no row that needs a value or cannot be true", async () => {
    withRows(
      row({ fact: "length", comparison: "between", low: 50, high: null }),
      row({ fact: "length", comparison: "between", low: 50, high: 10 })
    )
    expect(await shownIds()).toHaveLength(38)
  })

  it("adds to the left list's choice, never widens it", async () => {
    choose({ kind: "pipeline", id: "p-017" })
    withRows(row({ fact: "Diameter", comparison: "cited" }))
    const ids = await shownIds()
    expect(ids.every((id) => ["s-0166", "s-0167", "s-0168"].includes(id))).toBe(
      true
    )
  })
})

describe("a switch of network", () => {
  it("starts the choice, rows, group and sort over and keeps the table", () => {
    useStudio.setState({
      chosen: { kind: "unplaced" },
      rows: [row({ values: ["Brecken Gas Co."] })],
      group: "state",
      sort: { fact: "length", desc: true },
      tableOpen: true,
    })
    useStudio.getState().resetForNetwork("electric")
    const s = useStudio.getState()
    expect(s.chosen).toEqual({ kind: "all" })
    expect(s.rows).toEqual([])
    expect(s.group).toBeNull()
    expect(s.sort).toBeNull()
    expect(s.tableOpen).toBe(true)
  })
})

describe("the address", () => {
  it("opens Unplaced from c=u, and a pipeline from its id", () => {
    applyUrl("?c=u")
    expect(useStudio.getState().chosen).toEqual({ kind: "unplaced" })
    applyUrl("?c=p-014")
    expect(useStudio.getState().chosen).toEqual({
      kind: "pipeline",
      id: "p-014",
    })
  })

  it("writes only whole rows", () => {
    useStudio.setState({
      rows: [
        row({ values: ["Brecken Gas Co."] }),
        row({ fact: "length", comparison: "between", low: 5, high: null }),
      ],
    })
    expect(toSearchParams(currentView()).getAll("r")).toEqual([
      "owner,any-of,Brecken%20Gas%20Co.,,,",
    ])
  })

  it("drops a row it cannot read, and keeps the rest", () => {
    applyUrl(
      "?r=owner,any-of,Acme,,,&r=owner,sounds-like,Acme,,,&r=%25E0,is,x,,,"
    )
    expect(useStudio.getState().rows).toEqual([row({ values: ["Acme"] })])
  })

  it("reads the table's group and order, Z to A with a minus", () => {
    applyUrl("?g=state&o=-length")
    expect(useStudio.getState().group).toBe("state")
    expect(useStudio.getState().sort).toEqual({ fact: "length", desc: true })
  })
})
