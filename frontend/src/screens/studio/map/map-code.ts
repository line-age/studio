/*
 * The map's code: this screen's map and the map library, each in a chunk of
 * its own, since together they are larger than the rest of Studio.
 */

/** The public Mapbox token, or null when none is set: then no map is drawn. */
export function mapboxToken(): string | null {
  const token: unknown = import.meta.env.VITE_MAPBOX_TOKEN
  return typeof token === "string" && token.length > 0 ? token : null
}

/** The screen's map, fetched once however often it is asked for. */
export const loadStudioMap = () => import("./studio-map")

/**
 * Starts fetching the map's code, for the moment the screen starts reading
 * its data: the two arrive side by side, where the map's code used to be
 * asked for only once the data was in and the panels drawn. Nothing is
 * fetched without a token, and a fetch that fails says nothing here: the
 * map says so itself when it is drawn.
 */
export function preloadMap(): void {
  if (mapboxToken() === null) return
  void loadStudioMap().catch(() => undefined)
  // The library is asked for by the map component only when it mounts.
  void import("mapbox-gl").catch(() => undefined)
}
