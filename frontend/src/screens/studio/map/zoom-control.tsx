import { Icon } from "@/components/icons/icon"
import { IconButton } from "@/components/icon-button"

/**
 * In, the level, out (Figma ZoomControl, `6:214`), at the right of the map.
 * There is no gear under it and no north: the map never turns.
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
      className="flex flex-col items-center overflow-hidden rounded-lg border bg-background"
    >
      <IconButton
        label="Zoom in"
        onClick={onZoomIn}
        className="size-7.5 rounded-none text-strong-foreground [&_svg]:size-4.5"
      >
        <Icon name="plus" />
      </IconButton>
      <span className="flex h-5 w-8.75 items-center justify-center type-micro text-foreground">
        {level !== null && (
          <>
            <span className="sr-only">Zoom level </span>
            {Math.round(level)}
          </>
        )}
      </span>
      <IconButton
        label="Zoom out"
        onClick={onZoomOut}
        className="size-7.5 rounded-none text-strong-foreground [&_svg]:size-4.5"
      >
        <Icon name="minus" />
      </IconButton>
    </div>
  )
}
