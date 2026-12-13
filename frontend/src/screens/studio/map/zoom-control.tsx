import { Icon } from "@/components/icons/icon"
import { IconButton } from "@/components/icon-button"
import { cn } from "@/lib/utils"

import { MAP_BUTTON, MAP_SURFACE, releaseAfterPointer } from "./map-control"

/**
 * In, the level, out (Figma ZoomControl, `6:214`), at the right of the map:
 * one surface, its buttons the size of every map tile (`map-control.ts`) and
 * the level between them in the same width. There is no gear under it and
 * no north: the map never turns.
 */
export function ZoomControl({
  level,
  onZoomIn,
  onZoomOut,
}: {
  /** The zoom level as the map has it; shown whole. */
  level: number | null
  onZoomIn: () => void
  onZoomOut: () => void
}) {
  return (
    <div
      role="group"
      aria-label="Zoom"
      className={cn(MAP_SURFACE, "flex flex-col items-center")}
    >
      <IconButton
        label="Zoom in"
        onClick={(event) => {
          onZoomIn()
          releaseAfterPointer(event)
        }}
        className={cn(MAP_BUTTON, "text-strong-foreground")}
      >
        <Icon name="plus" />
      </IconButton>
      <span className="flex h-5 w-7.5 items-center justify-center type-micro text-foreground">
        {level !== null && (
          <>
            <span className="sr-only">Zoom level </span>
            {Math.round(level)}
          </>
        )}
      </span>
      <IconButton
        label="Zoom out"
        onClick={(event) => {
          onZoomOut()
          releaseAfterPointer(event)
        }}
        className={cn(MAP_BUTTON, "text-strong-foreground")}
      >
        <Icon name="minus" />
      </IconButton>
    </div>
  )
}
