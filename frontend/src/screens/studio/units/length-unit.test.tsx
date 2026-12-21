import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { FilterRow, ListedSection } from "@/data/derive"
import {
  formatLength,
  LENGTH_UNIT_KEY,
  readLengthUnit,
  wholeLength,
} from "@/data/length-unit"
import { mapViewWords } from "@/data/map-view"
import { GAS_WORDS } from "@/data/network-words"
import type { Session } from "@/data/session"
import { SessionContext } from "@/data/session-context"
import { testNetwork } from "@/test/network"

import { AccountMenu } from "../account/account-menu"
import { FILTERS, filterState } from "../filters"
import { addPoint, measureWords, startMeasure } from "../map/measure"
import { ScaleBar } from "../map/scale-bar"
import { useStudio } from "../studio-store"
import {
  columnsFor,
  footerOf,
  groupOfColumn,
  type ColumnContext,
} from "../table/columns"
import { asKept, asTyped, filterFacts, rowWords } from "../table/filter-facts"
import { FilterLine } from "../table/filter-row"
import { useUnits } from "./length-unit-store"

/*
 * Lengths in the unit a person chose. Studio measures and keeps every
 * length in km; these say what a person reads and types in miles, and that
 * the choice is theirs and kept. Every other test reads km (`setup.ts`).
 */

const network = testNetwork()

const section = (id: string) => {
  const found = network.sections.find((s) => s.id === id)
  if (!found) throw new Error(`no section ${id}`)
  return found as unknown as ListedSection
}

const ctx = (lengthUnit?: "mi" | "km"): ColumnContext => ({
  network,
  words: GAS_WORDS,
  editionYears: new Map(),
  statesOf: new Map(),
  lengthUnit,
})

const lengthColumn = () => {
  const column = columnsFor(GAS_WORDS).find((c) => c.id === "length")
  if (!column) throw new Error("no Length column")
  return column
}

describe("a length in words", () => {
  it("says miles to one place under ten, and whole from there", () => {
    expect(formatLength(8.04672, "mi")).toBe("5.0 mi")
    expect(formatLength(160.9344, "mi")).toBe("100 mi")
    expect(formatLength(160.9344, "km")).toBe("161 km")
    expect(wholeLength(3218.688, "mi")).toBe("2,000 mi")
  })

  it("says the map's width and a measured line in miles", () => {
    expect(mapViewWords("Tulsa", [-97, 36, -95, 37], "mi").note).toBe(
      "about 111 mi across"
    )
    expect(mapViewWords("Tulsa", [-97, 36, -95, 37]).note).toBe(
      "about 179 km across"
    )
    const line = addPoint(addPoint(startMeasure(), [0, 10]), [1, 10])
    expect(measureWords(line, null, "mi")).toBe("68 mi")
    expect(measureWords(line, null)).toBe("110 km")
  })
})

describe("the unit this browser keeps", () => {
  beforeEach(() => localStorage.removeItem(LENGTH_UNIT_KEY))

  it("is miles until a person chooses", () => {
    expect(readLengthUnit()).toBe("mi")
  })

  it("is the one chosen, and miles again for a word it does not know", () => {
    useUnits.getState().setLengthUnit("km")
    expect(readLengthUnit()).toBe("km")
    localStorage.setItem(LENGTH_UNIT_KEY, "furlongs")
    expect(readLengthUnit()).toBe("mi")
  })
})

describe("the table's Length column in miles", () => {
  it("words a cell, the sum and the band in miles, and still sorts by the line", () => {
    const column = lengthColumn()
    const one = section("s-1")
    expect(column.text(one, ctx("mi"))).toBe("68 mi")
    expect(column.text(one, ctx("km"))).toBe("110 km")
    expect(column.text(one, ctx())).toBe("110 km")
    expect(footerOf(column, [one, one], ctx("mi"))).toBe("Sum: 136 mi")
    expect(groupOfColumn(column, one, ctx("mi"))?.label).toBe("50 to 100 mi")
    expect(groupOfColumn(column, one, ctx("km"))?.label).toBe("100 km and over")
    expect(column.sortValue(one, ctx("mi"))).toBe(
      column.sortValue(one, ctx("km"))
    )
  })
})

describe("a Length filter in miles", () => {
  const fact = () => {
    const found = filterFacts(GAS_WORDS, "mi").find((f) => f.key === "length")
    if (!found) throw new Error("no Length fact")
    return found
  }
  const row: FilterRow = {
    fact: "length",
    comparison: "at-least",
    values: [],
    low: 160.9344,
    high: null,
    inAnyGroup: false,
    from: "person",
  }

  it("asks in miles; a number of any other fact is typed as it is kept", () => {
    expect(fact()).toMatchObject({ unit: "mi", perUnit: 1.609344 })
    const km = filterFacts(GAS_WORDS).find((f) => f.key === "length")
    expect(km).toMatchObject({ unit: "km" })
    expect(km).not.toHaveProperty("perUnit")
    expect(
      filterFacts(GAS_WORDS, "mi").find((f) => f.key === "diameter")
    ).not.toHaveProperty("perUnit")
  })

  it("keeps every digit typed, so a number never changes while it is typed", () => {
    expect(asTyped(asKept(1.2345, fact()), fact())).toBe(1.2345)
    expect(asTyped(asKept(0.0005, fact()), fact())).toBe(0.0005)
  })

  it("shows a length kept in km as miles, and keeps what is typed in km", async () => {
    const onChange = vi.fn()
    render(
      <FilterLine
        lead="Where"
        row={row}
        fact={fact()}
        facts={[fact()]}
        values={{ options: [], unknown: 0 }}
        labelOf={(value) => value}
        onChange={onChange}
        onRemove={vi.fn()}
      />
    )
    const box = screen.getByRole("spinbutton", { name: "Length from" })
    expect(box).toHaveValue(100)
    expect(box).toHaveAccessibleDescription("mi")
    await userEvent.type(box, "0")
    expect(onChange).toHaveBeenLastCalledWith({ ...row, low: 1609.344 })
  })

  it("words the panel's Length chip in miles, and in km when none is said", () => {
    const chip = FILTERS.find((f) => f.key === "length")
    const state = {
      ...filterState(useStudio.getInitialState()),
      lengthFrom: 160.9344,
      lengthTo: null,
    }
    const words = { editionLabel: (id: string) => id, tracerName: () => "" }
    expect(chip?.chip(state, { ...words, lengthUnit: "mi" }).label).toBe(
      "100 mi or longer"
    )
    expect(chip?.chip({ ...state, lengthFrom: 50 }, words).label).toBe(
      "50 km or longer"
    )
  })
})

describe("a row the Agent sets, in the chat's sentence", () => {
  it("says a length in the person's unit, and a size with its own", () => {
    const length: FilterRow = {
      fact: "length",
      comparison: "between",
      values: [],
      low: 160.9344,
      high: 321.8688,
      inAnyGroup: false,
      from: "agent",
    }
    const facts = filterFacts(GAS_WORDS, "mi")
    const factOf = (key: string) => facts.find((f) => f.key === key)
    expect(rowWords(length, undefined, undefined, factOf("length"))).toBe(
      "Length is between 100 mi and 200 mi"
    )
    expect(
      rowWords(
        { ...length, fact: "diameter", low: 12, high: 24 },
        undefined,
        undefined,
        factOf("diameter")
      )
    ).toBe("Diameter is between 12 in and 24 in")
    expect(rowWords(length)).toBe("Length is between 160.9344 and 321.8688")
  })
})

describe("the scale bar in miles", () => {
  it.each([
    [250, "Scale: 10 mi for each step"],
    [20, "Scale: 0.5 mi for each step"],
    [4, "Scale: 1000 ft for each step"],
    [0.5, "Scale: 100 ft for each step"],
  ])("at %s metres a pixel reads %s", (metresPerPixel, name) => {
    render(<ScaleBar metresPerPixel={metresPerPixel} unit="mi" />)
    expect(screen.getByRole("img", { name })).toBeInTheDocument()
  })
})

describe("choosing the unit in the account menu", () => {
  const local: Session = { kind: "local" }

  beforeEach(() => {
    localStorage.removeItem(LENGTH_UNIT_KEY)
    useUnits.setState({ lengthUnit: readLengthUnit() })
  })

  it("opens on miles, and Kilometres changes it and is kept", async () => {
    const user = userEvent.setup()
    render(
      <SessionContext value={local}>
        <AccountMenu />
      </SessionContext>
    )
    await user.click(screen.getByRole("button", { name: /Account/ }))
    expect(
      await screen.findByRole("menuitemradio", { name: "Miles" })
    ).toBeChecked()
    await user.click(screen.getByRole("menuitemradio", { name: "Kilometres" }))
    expect(useUnits.getState().lengthUnit).toBe("km")
    expect(readLengthUnit()).toBe("km")
    expect(
      screen.getByRole("menuitemradio", { name: "Kilometres" })
    ).toBeChecked()
  })
})
