import { sizeRow } from "@/test/size-row"
import { act, renderHook } from "@testing-library/react"
import { createElement, Suspense, type ReactNode } from "react"
import { beforeEach, describe, expect, it } from "vitest"

import {
  canNarrow,
  NO_CRITERIA,
  optionCounts,
  rangeNarrows,
  buildYear,
  sectionMatches,
  tracerOf,
} from "@/data/derive"
import { parseNetwork } from "@/data/schema"

import sample from "../../../../public/fixtures/sample.json"
import {
  ALL_OFF,
  filterCriteria,
  filtersInForce,
  filterState,
  type FilterState,
} from "../filters"
import { StudioDataProvider, useCriteria, useStudioData } from "../studio-data"
import { useStudio } from "../studio-store"

/*
 * Freezes what every filter leaves on the invented sample (38 sections, 8
 * pipelines, two editions), read as the list, the map and the counts read
 * it: the sections the switch shows, through the criteria the data provider
 * builds from the store. Nothing here renders the screen. The ids are
 * literals seen on the sample before the redesign; a change to one means
 * behaviour changed.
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

/** The screen's derived data as the store's state makes it now. */
async function read() {
  let hook!: ReturnType<typeof renderHook<Read, unknown>>
  await act(async () => {
    hook = renderHook(
      (): Read => ({
        data: useStudioData(),
        criteria: useCriteria(),
      }),
      { wrapper }
    )
  })
  const value = hook.result.current
  hook.unmount()
  return value
}

interface Read {
  data: ReturnType<typeof useStudioData>
  criteria: ReturnType<typeof useCriteria>
}

/** The sections that pass: shown by the switch, and matching the filters. */
async function passing(state: Partial<FilterState> = {}) {
  useStudio.setState(state)
  const { data, criteria } = await read()
  return data.scoped
    .flatMap((row) => row.sections)
    .filter((section) => sectionMatches(section, criteria))
    .map((section) => section.id)
    .sort()
}

const EVERY = [
  "s-0140",
  "s-0141",
  "s-0142",
  "s-0143",
  "s-0144",
  "s-0145",
  "s-0146",
  "s-0147",
  "s-0148",
  "s-0149",
  "s-0150",
  "s-0151",
  "s-0152",
  "s-0153",
  "s-0154",
  "s-0155",
  "s-0156",
  "s-0157",
  "s-0158",
  "s-0159",
  "s-0160",
  "s-0161",
  "s-0162",
  "s-0163",
  "s-0164",
  "s-0165",
  "s-0166",
  "s-0167",
  "s-0168",
  "s-0410",
  "s-0411",
  "s-0412",
  "s-0900",
  "s-0901",
  "s-0902",
  "s-0903",
  "s-0904",
  "s-0905",
]

/** What the switch shows on Pipelines: every section a row holds. */
const ON_PIPELINES = EVERY.filter((id) => !["s-0903", "s-0905"].includes(id))

beforeEach(() => {
  useStudio.setState(useStudio.getInitialState(), true)
})

describe("no filter", () => {
  it("passes every section of the sample", async () => {
    expect(await passing()).toEqual(EVERY)
  })

  it("has no filter in force", () => {
    expect(filtersInForce(useStudio.getState())).toEqual([])
  })
})

describe("status", () => {
  it("keeps the done sections", async () => {
    expect(await passing({ status: "done" })).toEqual([
      "s-0140",
      "s-0141",
      "s-0143",
      "s-0145",
      "s-0146",
      "s-0150",
      "s-0151",
      "s-0152",
      "s-0153",
      "s-0154",
      "s-0155",
      "s-0156",
      "s-0157",
      "s-0158",
      "s-0163",
      "s-0164",
      "s-0166",
      "s-0167",
      "s-0168",
      "s-0410",
      "s-0412",
    ])
  })

  it("keeps the sections in progress", async () => {
    expect(await passing({ status: "in-progress" })).toEqual([
      "s-0144",
      "s-0147",
      "s-0148",
      "s-0149",
      "s-0161",
      "s-0162",
      "s-0165",
      "s-0411",
    ])
  })

  it("keeps the sections not started", async () => {
    expect(await passing({ status: "not-started" })).toEqual([
      "s-0142",
      "s-0159",
      "s-0160",
      "s-0900",
      "s-0901",
      "s-0902",
      "s-0903",
      "s-0904",
      "s-0905",
    ])
  })

  it("keeps no section for sufficient, which none of the sample is", async () => {
    expect(await passing({ status: "sufficient" })).toEqual([])
  })

  it("goes back to all when the status already chosen is chosen again", () => {
    useStudio.getState().setStatus("done")
    expect(useStudio.getState().status).toBe("done")
    useStudio.getState().setStatus("done")
    expect(useStudio.getState().status).toBe("all")
  })
})

describe("Waiting for review", () => {
  it("keeps the sections with a claim waiting, not one with only a proposed link", async () => {
    // s-0146 to s-0902 wait only on a proposed pipeline or end: a link, not a
    // claim (plan 2026-12-18-001, KTD6).
    expect(await passing({ needsDecisionOnly: true })).toEqual(["s-0142"])
  })
})

describe("Changed since review", () => {
  it("keeps the one section changed since review", async () => {
    expect(await passing({ changedOnly: true })).toEqual(["s-0142"])
  })
})

describe("Unknown in", () => {
  it("keeps the sections whose diameter is Unknown", async () => {
    expect(await passing({ unknownIn: ["Diameter"] })).toEqual([
      "s-0142",
      "s-0148",
      "s-0159",
      "s-0160",
      "s-0162",
      "s-0900",
      "s-0901",
      "s-0902",
      "s-0903",
      "s-0904",
      "s-0905",
    ])
  })

  it("keeps the one section whose last seen is Unknown", async () => {
    expect(await passing({ unknownIn: ["Last seen"] })).toEqual(["s-0146"])
  })
})

describe("Company", () => {
  it("keeps the sections of one company's pipelines", async () => {
    expect(await passing({ companies: ["Harlow Gas Co."] })).toEqual([
      "s-0150",
      "s-0151",
      "s-0152",
      "s-0153",
      "s-0154",
      "s-0155",
      "s-0156",
      "s-0157",
      "s-0158",
      "s-0410",
      "s-0411",
      "s-0412",
    ])
  })

  it("keeps the sections of either of two companies", async () => {
    expect(
      await passing({
        companies: ["Brecken Gas Co.", "Marsh Fork Gathering Co."],
      })
    ).toEqual([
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
})

describe("Built", () => {
  it("keeps the sections built in 1935 or earlier, leaving out an Unknown build date", async () => {
    expect(await passing({ builtTo: 1935 })).toEqual([
      "s-0140",
      "s-0141",
      "s-0143",
      "s-0145",
      "s-0146",
      "s-0148",
      "s-0150",
      "s-0151",
      "s-0152",
      "s-0153",
      "s-0154",
      "s-0155",
      "s-0156",
      "s-0157",
      "s-0158",
      "s-0162",
      "s-0163",
      "s-0164",
      "s-0166",
      "s-0167",
      "s-0168",
      "s-0410",
      "s-0412",
    ])
  })

  it("keeps the sections built in 1936 or later", async () => {
    expect(await passing({ builtFrom: 1936 })).toEqual(["s-0410", "s-0412"])
  })
})

describe("Added", () => {
  it("keeps the sections added in a range of days, ends included", async () => {
    expect(
      await passing({ addedFrom: "2026-10-01", addedTo: "2026-10-15" })
    ).toEqual([
      "s-0146",
      "s-0147",
      "s-0148",
      "s-0160",
      "s-0161",
      "s-0162",
      "s-0902",
      "s-0903",
      "s-0904",
    ])
  })
})

describe("First shown by", () => {
  it("keeps the sections the 1931 edition is the first to show", async () => {
    expect(await passing({ firstSeenEditions: ["ed-1931"] })).toEqual([
      "s-0140",
      "s-0143",
      "s-0146",
      "s-0147",
      "s-0150",
      "s-0151",
      "s-0152",
      "s-0153",
      "s-0154",
      "s-0155",
      "s-0158",
      "s-0904",
      "s-0905",
    ])
  })
})

describe("Traced by", () => {
  it("keeps the sections one person traced", async () => {
    expect(await passing({ tracers: ["tracer-1"] })).toEqual([
      "s-0140",
      "s-0143",
      "s-0146",
      "s-0149",
      "s-0152",
      "s-0155",
      "s-0158",
      "s-0161",
      "s-0164",
      "s-0167",
      "s-0411",
      "s-0901",
      "s-0904",
    ])
  })
})

describe("State", () => {
  it("keeps every section for the one state the whole sample runs through", async () => {
    expect(await passing({ states: ["Oklahoma"] })).toEqual(EVERY)
  })

  it("keeps none for a state no section runs through", async () => {
    expect(await passing({ states: ["Kansas"] })).toEqual([])
  })
})

describe("Length", () => {
  it("keeps the sections from 20 to 40 km long", async () => {
    expect(await passing({ lengthFrom: 20, lengthTo: 40 })).toEqual([
      "s-0140",
      "s-0144",
      "s-0146",
      "s-0147",
      "s-0148",
      "s-0152",
      "s-0153",
      "s-0154",
      "s-0155",
      "s-0157",
      "s-0158",
      "s-0159",
      "s-0161",
      "s-0162",
      "s-0164",
      "s-0166",
      "s-0167",
      "s-0410",
      "s-0901",
      "s-0903",
      "s-0905",
    ])
  })

  it("keeps the one section 20 km long or shorter", async () => {
    expect(await passing({ lengthTo: 20 })).toEqual(["s-0145"])
  })
})

describe("Proposed end", () => {
  it("keeps the section a tool proposes an end for as a whole", async () => {
    expect(await passing({ proposedEnd: ["end"] })).toEqual(["s-0146"])
  })

  it("keeps the sections with a whole or a part proposed", async () => {
    expect(await passing({ proposedEnd: ["end", "cut"] })).toEqual([
      "s-0146",
      "s-0147",
    ])
  })
})

describe("Diameter", () => {
  it("keeps the sections with one cited diameter", async () => {
    expect(await passing({ rows: [sizeRow("16 in")] })).toEqual([
      "s-0150",
      "s-0151",
      "s-0152",
      "s-0153",
      "s-0154",
      "s-0155",
      "s-0156",
      "s-0157",
    ])
  })

  it("keeps the sections with either of two diameters", async () => {
    expect(await passing({ rows: [sizeRow("6 in", "10 in")] })).toEqual([
      "s-0146",
      "s-0147",
      "s-0149",
      "s-0161",
      "s-0163",
      "s-0164",
      "s-0165",
    ])
  })
})

describe("two filters together", () => {
  it("keeps only what passes both a diameter and a tracer", async () => {
    expect(
      await passing({ rows: [sizeRow("8 in")], tracers: ["tracer-1"] })
    ).toEqual(["s-0158", "s-0167", "s-0411"])
  })

  it("keeps only what passes both a status and an edition", async () => {
    expect(
      await passing({ status: "done", firstSeenEditions: ["ed-1931"] })
    ).toEqual([
      "s-0140",
      "s-0143",
      "s-0146",
      "s-0150",
      "s-0151",
      "s-0152",
      "s-0153",
      "s-0154",
      "s-0155",
      "s-0158",
    ])
  })

  it("names the panel's filter in force; a size asked for is a row, not a chip", () => {
    useStudio.setState({ rows: [sizeRow("8 in")], tracers: ["tracer-1"] })
    expect(
      filtersInForce(useStudio.getState()).map((filter) => filter.key)
    ).toEqual(["traced-by"])
  })
})

describe("the switch", () => {
  it("shows on Pipelines every section a row holds, a proposed pipeline's among them", async () => {
    expect(await passing({ scope: "pipelines" })).toEqual(ON_PIPELINES)
  })

  it("shows on Unplaced the sections in no pipeline", async () => {
    expect(await passing({ scope: "unplaced" })).toEqual([
      "s-0900",
      "s-0901",
      "s-0902",
      "s-0903",
      "s-0905",
    ])
  })

  it("pauses a filter about a section on its own on Pipelines", async () => {
    expect(
      await passing({ scope: "pipelines", tracers: ["tracer-1"] })
    ).toEqual(ON_PIPELINES)
    expect(filtersInForce(useStudio.getState())).toEqual([])
  })

  it("keeps a filter that is not about a section on its own in force on Pipelines", async () => {
    expect(
      await passing({ scope: "pipelines", rows: [sizeRow("8 in")] })
    ).toEqual([
      "s-0145",
      "s-0158",
      "s-0166",
      "s-0167",
      "s-0168",
      "s-0410",
      "s-0411",
      "s-0412",
    ])
  })

  it("puts a paused filter back in force when the switch goes back", async () => {
    useStudio.setState({ scope: "pipelines", tracers: ["tracer-1"] })
    useStudio.getState().setScope("all")
    expect(useStudio.getState().tracers).toEqual(["tracer-1"])
    expect(await passing()).toEqual([
      "s-0140",
      "s-0143",
      "s-0146",
      "s-0149",
      "s-0152",
      "s-0155",
      "s-0158",
      "s-0161",
      "s-0164",
      "s-0167",
      "s-0411",
      "s-0901",
      "s-0904",
    ])
  })

  it("keeps a filter about a section on its own in force on Unplaced", async () => {
    expect(await passing({ scope: "unplaced", tracers: ["tracer-1"] })).toEqual(
      ["s-0901"]
    )
  })

  it("asks nothing of the paused filters in the criteria on Pipelines", () => {
    const criteria = filterCriteria({
      ...filterState(useStudio.getState()),
      scope: "pipelines",
      tracers: ["tracer-1"],
      states: ["Oklahoma"],
      firstSeenEditions: ["ed-1931"],
      lengthFrom: 1,
      proposedEnd: ["cut"],
      rows: [sizeRow("8 in")],
    })
    expect(criteria.tracers).toBeUndefined()
    expect(criteria.states).toBeUndefined()
    expect(criteria.firstSeenEditions).toBeUndefined()
    expect(criteria.lengthFrom).toBeUndefined()
    expect(criteria.proposedEnd).toBeUndefined()
    expect(criteria.rows).toEqual([sizeRow("8 in")])
  })

  it("does not change the selection", () => {
    useStudio.getState().select(["s-0903"])
    useStudio.getState().setScope("pipelines")
    expect([...useStudio.getState().selection]).toEqual(["s-0903"])
  })

  it("moves off Unplaced only when something leads to a pipeline", () => {
    useStudio.setState({ scope: "unplaced" })
    useStudio.getState().showPipelines()
    expect(useStudio.getState().scope).toBe("all")
    useStudio.setState({ scope: "pipelines" })
    useStudio.getState().showPipelines()
    expect(useStudio.getState().scope).toBe("pipelines")
  })
})

describe("taking filters off", () => {
  it("turns one filter off by its key and leaves the others", () => {
    useStudio.setState({
      status: "done",
      rows: [sizeRow("8 in")],
      lengthFrom: 1,
      lengthTo: 9,
    })
    useStudio.getState().takeOff("length")
    const s = useStudio.getState()
    expect([s.lengthFrom, s.lengthTo, s.status, s.rows]).toEqual([
      null,
      null,
      "done",
      [sizeRow("8 in")],
    ])
  })

  it("leaves everything as it is for a key no filter has", () => {
    useStudio.setState({ status: "done" })
    useStudio.getState().takeOff("pipeline")
    expect(useStudio.getState().status).toBe("done")
  })

  it("turns every filter off with Clear all and leaves the switch", () => {
    useStudio.setState({
      scope: "unplaced",
      status: "done",
      needsDecisionOnly: true,
      changedOnly: true,
      unknownIn: ["Owner"],
      companies: ["Harlow Gas Co."],
      builtFrom: 1930,
      builtTo: 1931,
      addedFrom: "2026-09-01",
      addedTo: "2026-09-02",
      firstSeenEditions: ["ed-1931"],
      tracers: ["tracer-1"],
      states: ["Oklahoma"],
      lengthFrom: 1,
      lengthTo: 2,
      proposedEnd: ["end"],
      rows: [sizeRow("8 in")],
    })
    useStudio.getState().clearFilters()
    expect(filterState(useStudio.getState())).toEqual({
      scope: "unplaced",
      status: "all",
      needsDecisionOnly: false,
      changedOnly: false,
      unknownIn: [],
      companies: [],
      builtFrom: null,
      builtTo: null,
      addedFrom: null,
      addedTo: null,
      firstSeenEditions: [],
      tracers: [],
      states: [],
      lengthFrom: null,
      lengthTo: null,
      proposedEnd: [],
      rows: [],
    })
    expect(Object.keys(ALL_OFF)).not.toContain("scope")
  })
})

describe("the counts behind the Filters panel", () => {
  it("counts tracers through optionCounts with another filter in force", async () => {
    useStudio.setState({ rows: [sizeRow("8 in")] })
    const { data, criteria } = await read()
    expect(optionCounts(data.scoped, criteria, "tracers", tracerOf)).toEqual([
      { name: "tracer-1", count: 3 },
      { name: "tracer-2", count: 2 },
      { name: "tracer-3", count: 3 },
    ])
  })

  it("says a group narrows only when a choice leaves some sections and not all", () => {
    expect(canNarrow([{ count: 38 }], 38)).toBe(false)
    expect(canNarrow([{ count: 0 }, { count: 38 }], 38)).toBe(false)
    expect(canNarrow([{ count: 13 }, { count: 25 }], 38)).toBe(true)
    expect(canNarrow([], 0)).toBe(false)
  })

  it("says a range narrows when build years differ, and not on the sections in no pipeline", async () => {
    const all = await read()
    expect(rangeNarrows(all.data.scoped, buildYear)).toBe(true)
    useStudio.setState({ scope: "unplaced" })
    const unplaced = await read()
    expect(rangeNarrows(unplaced.data.scoped, buildYear)).toBe(false)
    expect(rangeNarrows(unplaced.data.scoped, (x) => x.addedAt)).toBe(true)
    expect(rangeNarrows([], buildYear)).toBe(false)
  })

  it("passes every section with no criteria at all", async () => {
    const { data } = await read()
    expect(
      data.scoped
        .flatMap((row) => row.sections)
        .filter((section) => sectionMatches(section, NO_CRITERIA)).length
    ).toBe(38)
  })
})
