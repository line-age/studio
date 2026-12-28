import { z } from "zod"

import { dataSource } from "./load-network"
import { studioFetch } from "./session"

/*
 * Which map scans Studio can show, and where their tiles are. One index file
 * lists them, prepared beside the tiles: a map a claim cites has a scan here
 * when its source's identifier is in the index. The sample has its own, made
 * by scripts/make-sample-scan.mjs; on store's data the gate, nginx or the dev
 * server answers /scans.
 */

/** One map's scan, cut into 256 px Web Mercator tiles. */
export type MapScan = {
  /** The tiles' address, with {z}, {x} and {y} in it. */
  tiles: string
  /** West, south, east, north, in degrees. */
  bounds: [number, number, number, number]
  minzoom: number
  maxzoom: number
}

const scanIndex = z.object({
  version: z.literal(1),
  scans: z.array(
    z.object({
      identifier: z.string().min(1),
      tiles: z.string().min(1),
      bounds: z.tuple([z.number(), z.number(), z.number(), z.number()]),
      minzoom: z.number().int(),
      maxzoom: z.number().int(),
    })
  ),
})

type Scans = ReadonlyMap<string, MapScan>

const NONE: Scans = new Map()

let kept: Promise<Scans> | undefined

/**
 * The scans by their map source's identifier, read once per page. Never
 * throws: with no index there are no scans. A read that got no answer is not
 * kept, so the next call asks again.
 */
export function loadScans(): Promise<Scans> {
  kept ??= readIndex().catch(() => {
    kept = undefined
    return NONE
  })
  return kept
}

async function readIndex(): Promise<Scans> {
  const response = await studioFetch(
    dataSource() === "store"
      ? "/scans/index.json"
      : "/fixtures/scans/index.json"
  )
  // The gate says so with a 502 when the scans do not answer it.
  if (response.status >= 500) throw new Error("The scans did not answer.")
  if (!response.ok) return NONE
  // An unknown path gets the app's own page with a 200: not JSON, no scans.
  const json: unknown = await response.json().catch(() => null)
  const parsed = scanIndex.safeParse(json)
  if (!parsed.success) return NONE
  return new Map(
    parsed.data.scans.map(({ identifier, ...scan }) => [identifier, scan])
  )
}
