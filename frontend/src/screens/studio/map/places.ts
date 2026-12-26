import { z } from "zod"

/** A place Mapbox found: what the list shows and where the map goes. */
export interface Place {
  id: string
  name: string
  /** The rest of its address: county, state, country. */
  region: string
  center: [number, number]
  /** Its extent, west south east north, when Mapbox gives one. */
  bbox?: [number, number, number, number]
}

/** Where the map is, to rank places near it first. */
export interface Near {
  center: [number, number]
}

const ENDPOINT = "https://api.mapbox.com/search/geocode/v6/forward"
const LIMIT = 5

const answer = z.object({
  features: z.array(
    z.object({
      id: z.string().optional(),
      properties: z.object({
        mapbox_id: z.string().optional(),
        name: z.string(),
        place_formatted: z.string().optional(),
        coordinates: z.object({ longitude: z.number(), latitude: z.number() }),
        bbox: z
          .tuple([z.number(), z.number(), z.number(), z.number()])
          .optional(),
      }),
    })
  ),
})

/**
 * Geocoding v6 forward search. Places near the map's centre come first
 * (`proximity`); the map's bounds are not sent, because both of Mapbox's
 * place APIs read `bbox` as a filter, not a bias, and a town just off the
 * screen would then not be found. The query goes to Mapbox only.
 */
function searchUrl(query: string, token: string, near: Near) {
  const url = new URL(ENDPOINT)
  url.searchParams.set("q", query)
  url.searchParams.set("limit", String(LIMIT))
  url.searchParams.set("proximity", near.center.join(","))
  url.searchParams.set("autocomplete", "true")
  url.searchParams.set("access_token", token)
  return url
}

/** The places Mapbox finds for a query, nearest the map first. */
export async function searchPlaces(
  query: string,
  token: string,
  near: Near,
  signal: AbortSignal
): Promise<Place[]> {
  const response = await fetch(searchUrl(query, token, near), { signal })
  if (!response.ok) throw new Error(`Mapbox said ${response.status}`)
  const { features } = answer.parse(await response.json())
  return features.map((f, i) => ({
    id: f.properties.mapbox_id ?? f.id ?? String(i),
    name: f.properties.name,
    region: f.properties.place_formatted ?? "",
    center: [
      f.properties.coordinates.longitude,
      f.properties.coordinates.latitude,
    ],
    bbox: f.properties.bbox,
  }))
}

const REVERSE = "https://api.mapbox.com/search/geocode/v6/reverse"

const reverseAnswer = z.object({
  features: z.array(z.object({ properties: z.object({ name: z.string() }) })),
})

/**
 * The town or city at a point (`place`), or its state (`region`), by
 * Geocoding v6 reverse, or null where Mapbox names none. Only the point goes to Mapbox.
 */
export async function placeAt(
  [longitude, latitude]: [number, number],
  token: string,
  signal: AbortSignal,
  kind: "place" | "region" = "place"
): Promise<string | null> {
  const url = new URL(REVERSE)
  url.searchParams.set("longitude", String(longitude))
  url.searchParams.set("latitude", String(latitude))
  url.searchParams.set("types", kind)
  url.searchParams.set("limit", "1")
  url.searchParams.set("access_token", token)
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error(`Mapbox said ${response.status}`)
  const { features } = reverseAnswer.parse(await response.json())
  return features[0]?.properties.name ?? null
}
