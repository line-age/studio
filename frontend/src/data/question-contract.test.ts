import { describe, expect, it } from "vitest"
import { z } from "zod"

import { ALL_SECTIONS, useStudio } from "@/screens/studio/studio-store"
import { lookingOf } from "@/screens/studio/looking"
import { mapViewOf } from "@/data/map-view"

/*
 * What Studio tells the Agent the screen shows (`lookingOf`) against the
 * Agent's contract for it (agent/contract/question.schema.json, Looking),
 * whose objects are closed: a field Studio sends and the Agent does not read
 * is refused there, so it fails here first.
 */

const SCHEMAS = import.meta.glob(
  "../../../agent/contract/question.schema.json",
  { eager: true, import: "default" }
)

const contract = Object.values(SCHEMAS)[0] as {
  $defs: Record<
    string,
    Exclude<Parameters<typeof z.fromJSONSchema>[0], boolean>
  >
}
const looking = z.fromJSONSchema({
  ...(contract.$defs.Looking as object),
  $defs: contract.$defs,
})

const network = {
  editions: [{ id: "e1", year: 1931, label: "1931 edition" }],
  pipelines: [
    { id: "p1", code: "P-1", name: "Sample trunk" },
    { id: "p2", code: "P-2", name: null },
  ],
}

const state = () => ({ ...useStudio.getState(), chatView: null })

describe("what the screen shows, as the Agent reads it", () => {
  it("sends the left list's choice, the grouping and the hidden pipelines by name", () => {
    const told = lookingOf(
      {
        ...state(),
        chosen: { kind: "pipeline", id: "p2" },
        group: "first_seen",
        hiddenPipelines: new Set(["p1"]),
      },
      network,
      null
    )
    expect(told).toMatchObject({
      chosen: "P-2",
      grouped_by: "First seen",
      hidden: ["Sample trunk"],
    })
    expect(looking.safeParse(told).success).toBe(true)
  })

  it("sends All sections with nothing grouped or hidden, and still validates", () => {
    const told = lookingOf({ ...state(), chosen: ALL_SECTIONS }, network, null)
    expect(told.chosen).toBe("All sections")
    expect(told).not.toHaveProperty("grouped_by")
    expect(told).not.toHaveProperty("hidden")
    expect(looking.safeParse(told).success).toBe(true)
  })

  it("sends where the map is while its chip is on, and the Agent's contract takes it", () => {
    const view: [number, number, number, number] = [-97, 35, -96, 36]
    const map_view = mapViewOf(view, false, "Sampleton")
    expect(map_view).toEqual({
      place: "Sampleton",
      across_km: 91,
      bounds: view,
    })
    const told = { ...lookingOf(state(), network, null), map_view }
    expect(looking.safeParse(told).success).toBe(true)
    // Taken off, or no map drawn: nothing of the map goes.
    expect(mapViewOf(view, true, "Sampleton")).toBeUndefined()
    expect(mapViewOf(null, false, null)).toBeUndefined()
  })

  it("is refused by the contract when it sends a field the Agent does not read", () => {
    const told = { ...lookingOf(state(), network, null), extra: 1 }
    expect(looking.safeParse(told).success).toBe(false)
  })
})
