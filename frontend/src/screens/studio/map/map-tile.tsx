import type { MouseEvent } from "react"

import { Icon, type IconName } from "@/components/icons/icon"
import { IconButton } from "@/components/icon-button"
import { cn } from "@/lib/utils"

import { MAP_BUTTON, MAP_SURFACE, releaseAfterPointer } from "./map-control"

/** The tiles the redesign draws (Figma MapTile, `14:1505`), and the map key's. */
type MapTool = "search a place" | "measure" | "map key"

const TILE: Record<MapTool, { icon: IconName; label: string }> = {
  "search a place": { icon: "search", label: "Search a place" },
  measure: { icon: "measure", label: "Measure" },
  "map key": { icon: "layers", label: "Map key" },
}

/**
 * A single floating tool, 30 square with an 18 icon, in the map's one size
 * system (`map-control.ts`; Figma MapTile, `14:1505`). Search a place,
 * Measure and the map key sit at the left, in one column. A tool that is in use or open is
 * `on`; one that opens something beside it says whether it is `expanded`.
 */
export function MapTile({
  tool,
  onClick,
  on,
  expanded,
  className,
}: {
  tool: MapTool
  onClick: () => void
  /** For a toggle: whether the tool is in use. */
  on?: boolean
  /** For a tile that opens something beside it: whether it is open. */
  expanded?: boolean
  className?: string
}) {
  const { icon, label } = TILE[tool]
  return (
    <IconButton
      label={label}
      on={on}
      aria-expanded={expanded}
      onClick={(event: MouseEvent<HTMLButtonElement>) => {
        onClick()
        releaseAfterPointer(event)
      }}
      className={cn(
        MAP_SURFACE,
        MAP_BUTTON,
        "text-strong-foreground",
        className
      )}
    >
      <Icon name={icon} />
    </IconButton>
  )
}
