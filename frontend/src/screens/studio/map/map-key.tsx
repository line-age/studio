import { useState } from "react"

import { Icon } from "@/components/icons/icon"
import { RemoveButton } from "@/components/remove-button"
import { cn } from "@/lib/utils"

import type { LegendRow } from "../chat-colours"
import { useWords } from "../words-context"
import { MAP_ARRIVE, MAP_SURFACE } from "./map-control"
import { LegendBlock } from "../widgets/blocks/legend-block"
import { MapLine } from "./map-line"
import { MapTile } from "./map-tile"

/** Where this browser keeps whether the key is open. */
const OPEN_KEY = "studio.map-key-open"

const readOpen = () => {
  try {
    return localStorage.getItem(OPEN_KEY) === "1"
  } catch {
    return false
  }
}

const writeOpen = (open: boolean) => {
  try {
    localStorage.setItem(OPEN_KEY, open ? "1" : "0")
  } catch {
    // Storage refused (a private window): the key still opens and folds.
  }
}

/**
 * The map key at the bottom left of the map, above the scale bar: how lines are drawn. It does not list the pipelines'
 * colours: the left list's squares say them (the owner, 2026-12-13). Colour
 * only changes the hue: weight keeps its meaning, and dashed is proposed. It starts folded to a "Map key" tile, an icon like the
 * other tiles (the owner, 2026-12-13); open, the
 * key stands under the tile, the last one of the column at the map's top
 * right, so nothing in the column moves and it never meets what the tiles
 * above open to their left; this browser remembers it open. While the chat
 * has coloured the map (KTD9), its colours follow, as its legend says them.
 */
export function MapKey({
  colours,
  onRemoveColours,
}: {
  /** The chat's colours while it has coloured the map; none otherwise. */
  colours?: readonly LegendRow[]
  /** Takes the chat's colours off the map, and their legend with them. */
  onRemoveColours?: () => void
}) {
  const w = useWords()
  const [open, setOpen] = useState(readOpen)
  const toggle = (next: boolean) => {
    setOpen(next)
    writeOpen(next)
  }
  return (
    <div className="relative">
      <MapTile
        tool="map key"
        on={open}
        expanded={open}
        onClick={() => toggle(!open)}
      />
      {open && (
        <section
          aria-label="Map key"
          className={cn(
            MAP_SURFACE,
            MAP_ARRIVE,
            "origin-top-right",
            "absolute top-full right-0 mt-1.5 flex w-max flex-col items-start gap-1.25 px-2.5 py-2"
          )}
        >
          <h2 className="flex w-full items-center justify-between gap-2 type-micro-strong text-muted-foreground">
            Map key
            <button
              type="button"
              aria-label="Fold the map key"
              onClick={() => toggle(false)}
              className="-my-0.5 -mr-1 flex size-4 items-center justify-center rounded-sm hover:bg-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <Icon name="chevron-down" className="size-3" />
            </button>
          </h2>
          <ul className="flex flex-col gap-1.25">
            <Row kind="placed">{`In a ${w.line}`}</Row>
            <Row kind="unplaced">Unplaced</Row>
            <Row kind="proposed">Proposed</Row>
          </ul>
          {colours?.length ? (
            <section
              aria-label="Colours from the chat"
              className="flex w-full flex-col gap-1.25"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="type-micro-strong text-muted-foreground">
                  Colours from the chat
                </h3>
                {onRemoveColours && (
                  <RemoveButton
                    label="Remove the colours from the chat"
                    onClick={onRemoveColours}
                  />
                )}
              </div>
              <LegendBlock block={{ items: colours }} className="px-0" />
            </section>
          ) : null}
        </section>
      )}
    </div>
  )
}

function Row({
  kind,
  children,
}: {
  kind: Parameters<typeof MapLine>[0]["kind"]
  children: string
}) {
  return (
    <li className="flex items-center gap-2">
      <MapLine kind={kind} />
      <span className="type-meta whitespace-nowrap text-foreground">
        {children}
      </span>
    </li>
  )
}
