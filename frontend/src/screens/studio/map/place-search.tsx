import { useEffect, useId, useState, type KeyboardEvent } from "react"

import { SearchBox } from "@/components/search-box"
import { cn } from "@/lib/utils"

import { MAP_ARRIVE, MAP_SURFACE } from "./map-control"
import { searchPlaces, type Near, type Place } from "./places"

/** How long the typing rests before a search goes out. */
const REST_MS = 250

type Found =
  | { status: "idle" }
  | { status: "searching" }
  | { status: "failed" }
  | { status: "done"; query: string; places: Place[] }

/**
 * The small search box beside the Search a place tile: typing searches
 * places with Mapbox, the results list under the box (name, then region),
 * and the arrow keys and Enter, or a click, pick one. Esc closes it.
 */
export function PlaceSearch({
  token,
  near,
  onPick,
  onClose,
}: {
  /** The map's Mapbox token. Empty: place search cannot run. */
  token: string
  /** Read when a search goes out: where the map is then. */
  near: () => Near
  onPick: (place: Place) => void
  onClose: () => void
}) {
  const listId = useId()
  const [query, setQuery] = useState("")
  const [found, setFound] = useState<Found>({ status: "idle" })
  const [active, setActive] = useState(0)
  const trimmed = query.trim()

  useEffect(() => {
    if (!token || trimmed === "") return
    const abort = new AbortController()
    const timer = setTimeout(() => {
      setFound({ status: "searching" })
      searchPlaces(trimmed, token, near(), abort.signal)
        .then((places) => {
          if (abort.signal.aborted) return
          setActive(0)
          setFound({ status: "done", query: trimmed, places })
        })
        .catch(() => {
          if (!abort.signal.aborted) setFound({ status: "failed" })
        })
    }, REST_MS)
    return () => {
      clearTimeout(timer)
      abort.abort()
    }
    // `near` is read when the search goes out, not a reason to search again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, trimmed])

  // Only the answer to what the box holds now: while a new search waits,
  // the last one's places are not shown and cannot be picked.
  const current = found.status === "done" && found.query === trimmed
  const places = current ? found.places : []

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      event.preventDefault()
      onClose()
    } else if (event.key === "ArrowDown" && places.length > 0) {
      event.preventDefault()
      setActive((i) => (i + 1) % places.length)
    } else if (event.key === "ArrowUp" && places.length > 0) {
      event.preventDefault()
      setActive((i) => (i - 1 + places.length) % places.length)
    } else if (event.key === "Enter" && places[active]) {
      event.preventDefault()
      onPick(places[active])
    }
  }

  const line = !token
    ? "Place search needs a map token"
    : trimmed === ""
      ? null
      : found.status === "failed"
        ? "Couldn't search places. Try again in a moment."
        : current && found.places.length === 0
          ? "No places found"
          : null

  return (
    <div
      role="search"
      aria-label="Search a place"
      className={cn(
        MAP_SURFACE,
        MAP_ARRIVE,
        "flex w-64 origin-top-right flex-col gap-1 p-1"
      )}
    >
      <SearchBox
        // The box opens to be typed in.
        autoFocus
        role="combobox"
        aria-label="Place"
        aria-autocomplete="list"
        aria-expanded={places.length > 0}
        aria-controls={places.length > 0 ? listId : undefined}
        aria-activedescendant={
          places[active] ? `${listId}-${active}` : undefined
        }
        placeholder="Search a place"
        value={query}
        disabled={!token}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={onKeyDown}
      />
      {places.length > 0 && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Places"
          className="flex flex-col"
        >
          {places.map((place, i) => (
            <li
              key={place.id}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              // Pointer only: the keyboard picks from the box.
              onClick={() => onPick(place)}
              onMouseMove={() => setActive(i)}
              className="flex cursor-pointer flex-col rounded-md px-2 py-1 aria-selected:bg-hover"
            >
              <span className="truncate type-label-strong text-strong-foreground">
                {place.name}
              </span>
              {place.region && (
                <span className="truncate type-meta text-muted-foreground">
                  {place.region}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {line && (
        <p role="status" className="px-2 py-1 type-meta text-muted-foreground">
          {line}
        </p>
      )}
    </div>
  )
}
