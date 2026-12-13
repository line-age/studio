import { useState } from "react"

import { ColourSwatch } from "@/components/colour-swatch"
import { Icon } from "@/components/icons/icon"
import { cn } from "@/lib/utils"

import { useWords } from "../words-context"
import { MAP_SURFACE } from "./map-control"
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

/** A colour the map gives a pipeline, and the name it stands for. */
interface KeyColour {
  label: string
  color: string
}

/** How many colours the key names before "n more". */
const SHOWN = 2

/**
 * The map key at the bottom left of the map, above the scale bar (Figma
 * MapKey, `14:1473`): how lines are drawn, and once pipelines have colours,
 * what the colours stand for. Colour only changes the hue: dash and weight
 * keep their meaning. It starts folded to a "Map key" tile, an icon like the
 * other tiles (the owner, 2026-12-13; Figma draws it open only); open, the
 * key stands above the tile, the top one of the column, so nothing in the
 * column moves and it never covers what the tiles below open beside them, and this browser
 * remembers it open.
 */
export function MapKey({
  colours = [],
}: {
  /** The pipelines given a colour, in the list's order. None: "Colour=none". */
  colours?: readonly KeyColour[]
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
            "absolute bottom-full left-0 mb-1.5 flex w-max flex-col items-start gap-1.25 px-2.5 py-2"
          )}
        >
          <h2 className="flex w-full items-center justify-between gap-2 type-micro-strong text-muted-foreground">
            Map key
            <button
              type="button"
              aria-label="Fold the map key"
              onClick={() => toggle(false)}
              className="-my-0.5 -mr-1 flex size-4 items-center justify-center rounded-sm hover:bg-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              <Icon name="chevron-down" className="size-3" />
            </button>
          </h2>
          <ul className="flex flex-col gap-1.25">
            <Row kind="placed">{`In a ${w.line}`}</Row>
            <Row kind="unplaced">{`In no ${w.line}`}</Row>
            <Row kind="unknown">A fact is Unknown</Row>
            <Row kind="proposed">Proposed</Row>
          </ul>
          {colours.length > 0 && (
            <>
              <h3 className="type-micro-strong text-muted-foreground">
                Colour: the {w.line}
              </h3>
              <ul className="flex max-w-56 flex-wrap gap-x-2 gap-y-1">
                {colours.slice(0, SHOWN).map((colour) => (
                  <li
                    key={colour.label}
                    className="flex min-w-0 items-center gap-1.25"
                  >
                    <ColourSwatch color={colour.color} />
                    <span className="truncate type-meta text-foreground">
                      {colour.label}
                    </span>
                  </li>
                ))}
              </ul>
              {colours.length > SHOWN && (
                <p className="type-micro text-muted-foreground">
                  {colours.length - SHOWN} more
                </p>
              )}
            </>
          )}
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
