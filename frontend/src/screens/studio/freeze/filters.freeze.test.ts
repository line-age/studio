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
import { filterOptions } from "../panels/filter-options"
import {
  ALL_OFF,
  filterCriteria,
  filtersInForce,
  filterState,
  type FilterState,
} from "../filters"
import {
  StudioDataProvider,
  useCriteria,
  useStudioData,
  useVisiblePipelines,
} from "../studio-data"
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
        rows: useVisiblePipelines(),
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
  rows: ReturnType<typeof useVisiblePipelines>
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

  it("lists every pipeline, the proposed one, then the two edition rows", async () => {
    const { rows } = await read()
    expect(rows.map((row) => [row.id, row.sections.length])).toEqual([
      ["p-012", 7],
      ["p-013", 4],
      ["p-014", 9],
      ["p-015", 2],
      ["p-016", 5],
      ["p-017", 3],
      ["p-041", 3],
      ["p-031", 3],
      ["unassigned:ed-1931", 1],
      ["unassigned:ed-1937", 4],
    ])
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

describe("Proposals waiting", () => {
  it("keeps the sections with a proposal waiting", async () => {
    expect(await passing({ needsDecisionOnly: true })).toEqual([
      "s-0142",
      "s-0146",
      "s-0147",
      "s-0900",
      "s-0901",
      "s-0902",
    ])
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
    expect(await passing({ diameters: ["16 in"] })).toEqual([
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
    expect(await passing({ diameters: ["6 in", "10 in"] })).toEqual([
      "s-0146",
      "s-0147",
      "s-0149",
      "s-0161",
      "s-0163",
      "s-0164",
      "s-0165",
    ])
  })

  it("keeps a pipeline's row whole while only some of its sections pass", async () => {
    useStudio.setState({ diameters: ["16 in"] })
    const { rows } = await read()
    expect(rows.map((row) => [row.id, row.sections.length])).toEqual([
      ["p-014", 9],
    ])
  })
})

describe("two filters together", () => {
  it("keeps only what passes both a diameter and a tracer", async () => {
    expect(
      await passing({ diameters: ["8 in"], tracers: ["tracer-1"] })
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

  it("names both filters in force, in chip order", () => {
    useStudio.setState({ diameters: ["8 in"], tracers: ["tracer-1"] })
    expect(
      filtersInForce(useStudio.getState()).map((filter) => filter.key)
    ).toEqual(["traced-by", "diameters"])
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

  it("lists on Unplaced one row per edition", async () => {
    useStudio.setState({ scope: "unplaced" })
    const { rows } = await read()
    expect(rows.map((row) => [row.id, row.sections.length])).toEqual([
      ["unassigned:ed-1931", 1],
      ["unassigned:ed-1937", 4],
    ])
  })

  it("pauses a filter about a section on its own on Pipelines", async () => {
    expect(
      await passing({ scope: "pipelines", tracers: ["tracer-1"] })
    ).toEqual(ON_PIPELINES)
    expect(filtersInForce(useStudio.getState())).toEqual([])
  })

  it("keeps a filter that is not about a section on its own in force on Pipelines", async () => {
    expect(await passing({ scope: "pipelines", diameters: ["8 in"] })).toEqual([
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
      diameters: ["8 in"],
    })
    expect(criteria.tracers).toBeUndefined()
    expect(criteria.states).toBeUndefined()
    expect(criteria.firstSeenEditions).toBeUndefined()
    expect(criteria.lengthFrom).toBeUndefined()
    expect(criteria.proposedEnd).toBeUndefined()
    expect(criteria.diameters).toEqual(["8 in"])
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
      diameters: ["8 in"],
      lengthFrom: 1,
      lengthTo: 9,
    })
    useStudio.getState().takeOff("length")
    const s = useStudio.getState()
    expect([s.lengthFrom, s.lengthTo, s.status, s.diameters]).toEqual([
      null,
      null,
      "done",
      ["8 in"],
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
      diameters: ["8 in"],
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
      diameters: [],
    })
    expect(Object.keys(ALL_OFF)).not.toContain("scope")
  })
})

describe("the counts behind the Filters panel", () => {
  /** The panel's options as the store's state makes them now. */
  async function options(state: Partial<FilterState> = {}) {
    useStudio.setState(state)
    const { data, criteria } = await read()
    return filterOptions({
      summaries: data.scoped,
      network: data.network,
      owners: data.owners,
      statesOf: data.statesOf,
      editionYears: data.editionYears,
      criteria,
      s: filterState(useStudio.getState()),
    })
  }

  it("counts each status and the proposals waiting over the whole sample", async () => {
    const o = await options()
    expect(o.counts).toEqual({
      all: 38,
      status: { "not-started": 9, "in-progress": 8, sufficient: 0, done: 21 },
      needsDecision: 6,
    })
  })

  it("counts each option of a group over the whole sample", async () => {
    const o = await options()
    expect(o.editions).toEqual([
      { name: "ed-1931", count: 13 },
      { name: "ed-1937", count: 25 },
    ])
    expect(o.tracers).toEqual([
      { name: "tracer-1", count: 13 },
      { name: "tracer-2", count: 13 },
      { name: "tracer-3", count: 12 },
    ])
    expect(o.ends).toEqual([
      { name: "end", count: 1 },
      { name: "cut", count: 1 },
    ])
    expect(o.lengths).toEqual([18, 83])
    expect(o.changed).toBe(1)
    expect(o.states).toEqual([{ name: "Oklahoma", count: 38 }])
    expect(o.companies).toEqual([
      { name: "Adair Pipe Line Co.", count: 9 },
      { name: "Brecken Gas Co.", count: 3 },
      { name: "Calder Valley Gas Co.", count: 7 },
      { name: "Harlow Gas Co.", count: 12 },
      { name: "Marsh Fork Gathering Co.", count: 5 },
    ])
    expect(o.diameters).toEqual([
      { name: "6 in", count: 4 },
      { name: "8 in", count: 8 },
      { name: "10 in", count: 3 },
      { name: "12 in", count: 4 },
      { name: "16 in", count: 8 },
    ])
    expect(o.attributes).toEqual([
      { name: "Owner", count: 11 },
      { name: "Operator", count: 31 },
      { name: "Diameter", count: 11 },
      { name: "Status", count: 15 },
      { name: "First seen", count: 0 },
      { name: "Last seen", count: 1 },
      { name: "Build date", count: 15 },
      { name: "Geometry", count: 3 },
    ])
    expect(o.span).toEqual([1929, 1936])
    expect(o.added).toEqual(["2026-09-01", "2026-11-05"])
  })

  it("shows every group but State on All, since the whole sample is in one state", async () => {
    expect((await options()).show).toEqual({
      editions: true,
      tracers: true,
      states: false,
      length: true,
      ends: true,
      companies: true,
      diameters: true,
      built: true,
      added: true,
      unknownIn: true,
      needsDecision: true,
      changed: true,
    })
  })

  it("hides the groups about a section on its own on Pipelines", async () => {
    const o = await options({ scope: "pipelines" })
    expect(o.counts.all).toBe(36)
    expect(o.show).toEqual({
      editions: false,
      tracers: false,
      states: false,
      length: false,
      ends: false,
      companies: true,
      diameters: true,
      built: true,
      added: true,
      unknownIn: true,
      needsDecision: true,
      changed: true,
    })
  })

  it("hides on Unplaced what the sections in no pipeline cannot tell apart", async () => {
    const o = await options({ scope: "unplaced" })
    expect(o.counts).toEqual({
      all: 5,
      status: { "not-started": 5, "in-progress": 0, sufficient: 0, done: 0 },
      needsDecision: 3,
    })
    expect(o.show).toEqual({
      editions: true,
      tracers: true,
      states: false,
      length: true,
      ends: false,
      companies: false,
      diameters: false,
      built: false,
      added: true,
      unknownIn: true,
      needsDecision: true,
      changed: false,
    })
  })

  it("counts a group after every other filter but its own", async () => {
    const o = await options({ diameters: ["16 in"] })
    expect(o.counts.all).toBe(8)
    // Its own options are counted without it.
    expect(o.diameters).toEqual([
      { name: "6 in", count: 4 },
      { name: "8 in", count: 8 },
      { name: "10 in", count: 3 },
      { name: "12 in", count: 4 },
      { name: "16 in", count: 8 },
    ])
    expect(o.companies).toEqual([
      { name: "Adair Pipe Line Co.", count: 8 },
      { name: "Brecken Gas Co.", count: 0 },
      { name: "Calder Valley Gas Co.", count: 0 },
      { name: "Harlow Gas Co.", count: 8 },
      { name: "Marsh Fork Gathering Co.", count: 0 },
    ])
    expect(o.show).toEqual({
      editions: true,
      tracers: true,
      states: false,
      length: true,
      ends: false,
      companies: false,
      diameters: true,
      built: true,
      added: true,
      unknownIn: false,
      needsDecision: false,
      changed: false,
    })
  })

  it("counts tracers through optionCounts with another filter in force", async () => {
    useStudio.setState({ diameters: ["8 in"] })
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
