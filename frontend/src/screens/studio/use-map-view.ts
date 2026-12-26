import { useEffect } from "react"
import { create } from "zustand"

import type { Bounds } from "@/data/derive"
import { mapViewOf, mapViewWords, placeKind } from "@/data/map-view"
import type { Looking } from "@/data/question"

import { mapboxToken } from "./map/map-code"
import { useLengthUnit } from "./units/length-unit-store"
import { placeAt } from "./map/places"
import { useStudio, type StudioState } from "./studio-store"

/** A point's place as Mapbox named it, kept by a key ~1 km wide. */
const named = new Map<string, string | null>()
const keyOf = ([lng, lat]: [number, number]) =>
  `${lng.toFixed(2)},${lat.toFixed(2)}`

/**
 * The place at the map's centre, once named; null while it is not, where
 * there is none, or when the geocoder could not say. Never an earlier view's.
 */
const useMapViewPlace = create<{ place: string | null }>(() => ({
  place: null,
}))

const centreOf = ([w, s, e, n]: Bounds): [number, number] => [
  (w + e) / 2,
  (s + n) / 2,
]

/**
 * Names the place at the map's centre a moment after the map stops (Mapbox
 * Geocoding reverse; nothing without a token). Mounted once, by the chat.
 * The earlier name goes as soon as the map moves, so a question never carries
 * one view's bounds with another's name.
 */
export function useNameMapView() {
  const view = useStudio((s) => s.view)
  useEffect(() => {
    const token = mapboxToken()
    const kind = view ? placeKind(view) : null
    const key = view && kind ? `${kind}:${keyOf(centreOf(view))}` : null
    if (key && named.has(key)) {
      useMapViewPlace.setState({ place: named.get(key) ?? null })
      return
    }
    useMapViewPlace.setState({ place: null })
    if (!view || !token || !key || !kind) return
    const stop = new AbortController()
    const timer = setTimeout(() => {
      placeAt(centreOf(view), token, stop.signal, kind)
        .then((place) => {
          named.set(key, place)
          useMapViewPlace.setState({ place })
        })
        // Not named (offline, refused): the chip says "This part of the map".
        .catch(() => undefined)
    }, 400)
    return () => {
      clearTimeout(timer)
      stop.abort()
    }
  }, [view])
}

const carriesNothing = (
  s: Pick<StudioState, "agentAttachments" | "agentRefs">
) => s.agentAttachments.length === 0 && s.agentRefs.length === 0

/**
 * The map view's chip words, or none while it is off, no map is drawn, or
 * something is attached: "here" is then where that is, not the screen.
 */
export function useMapViewChip(): { value: string; note: string } | null {
  const view = useStudio((s) => s.view)
  const off = useStudio((s) => s.mapViewOff || !carriesNothing(s))
  const place = useMapViewPlace((s) => s.place)
  const unit = useLengthUnit()
  return view && !off ? mapViewWords(place, view, unit) : null
}

/** The map view as the question goes now, read when Send is pressed. */
export function mapViewNow(): Looking["map_view"] {
  const s = useStudio.getState()
  return mapViewOf(
    s.view,
    s.mapViewOff || !carriesNothing(s),
    useMapViewPlace.getState().place
  )
}
