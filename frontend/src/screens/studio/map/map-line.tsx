import { cn } from "@/lib/utils"

/**
 * How a section can be drawn (Figma MapLine, `14:1385`): placed is "In a
 * pipeline", unplaced "In no pipeline", unknown "Unknown stretch".
 */
type MapLineKind =
  | "placed"
  | "unplaced"
  | "unknown"
  | "proposed"
  | "selected"
  | "pointed"
  | "faint"

/**
 * The line widths the map draws, in pixels, as MapLine has them. Weight says
 * placement; the map and its key read them here.
 */
export const LINE_WIDTH = {
  placed: 3,
  unplaced: 1.5,
  proposed: 2,
  /** Added to a selected line's own width: the blue band under it. */
  selectedBand: 5,
  /** Added to a selected line's own width: the white between it and the band. */
  selectedGap: 3,
  halo: 11,
  /** The line whose geometry is being edited, in the selection's blue. */
  edited: 5,
  /** A line as it was, under the one it became. */
  before: 2,
} as const

/**
 * A short sample of a line drawn the way the map draws it, 44 by 12: for the
 * map key. Heavy and solid in a pipeline, thin in none, dotted where a fact
 * is Unknown, purple and dashed for proposed, its own look on a blue band
 * when selected, a pale halo under a line pointed at, and pale for the rest of the network.
 */
export function MapLine({ kind }: { kind: MapLineKind }) {
  const width =
    kind === "placed" ||
    kind === "faint" ||
    kind === "pointed" ||
    kind === "selected"
      ? LINE_WIDTH.placed
      : kind === "proposed"
        ? LINE_WIDTH.proposed
        : LINE_WIDTH.unplaced
  return (
    <svg
      viewBox="0 0 44 12"
      aria-hidden="true"
      fill="none"
      strokeLinecap="round"
      className="h-3 w-11 shrink-0"
    >
      {kind === "pointed" && (
        <path
          d="M7 6H37"
          strokeWidth={LINE_WIDTH.halo}
          className="stroke-map-selected opacity-25"
        />
      )}
      {kind === "selected" && (
        <>
          <path
            d="M5 6H39"
            strokeWidth={LINE_WIDTH.placed + LINE_WIDTH.selectedBand}
            className="stroke-map-selected"
          />
          <path
            d="M5 6H39"
            strokeWidth={LINE_WIDTH.placed + LINE_WIDTH.selectedGap}
            className="stroke-background"
          />
        </>
      )}
      <path
        d={kind === "selected" ? "M5 6H39" : "M3 6H41"}
        strokeWidth={width}
        strokeDasharray={
          kind === "unknown" ? "0.5 5" : kind === "proposed" ? "6 6" : undefined
        }
        className={cn(
          kind === "faint" && "stroke-off-foreground",
          kind === "proposed" && "stroke-state-proposed",
          kind !== "faint" && kind !== "proposed" && "stroke-foreground"
        )}
      />
    </svg>
  )
}
