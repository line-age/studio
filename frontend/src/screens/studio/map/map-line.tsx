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
  selected: 5,
  /** A selected line the chat coloured: the selection's blue as an edge round it. */
  selectedEdge: 9,
  halo: 11,
  /** A line as it was, under the one it became. */
  before: 2,
} as const

/**
 * A short sample of a line drawn the way the map draws it, 44 by 12: for the
 * map key. Heavy and solid in a pipeline, thin in none, dotted where a fact
 * is Unknown, purple and dashed for proposed, blue and wide when selected, a
 * pale halo under a line pointed at, and pale for the rest of the network.
 */
export function MapLine({ kind }: { kind: MapLineKind }) {
  const width =
    kind === "placed" || kind === "faint" || kind === "pointed"
      ? LINE_WIDTH.placed
      : kind === "proposed"
        ? LINE_WIDTH.proposed
        : kind === "selected"
          ? LINE_WIDTH.selected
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
      <path
        d="M3 6H41"
        strokeWidth={width}
        strokeDasharray={
          kind === "unknown" ? "0.5 5" : kind === "proposed" ? "6 6" : undefined
        }
        className={cn(
          kind === "faint" && "stroke-off-foreground",
          kind === "proposed" && "stroke-state-proposed",
          kind === "selected" && "stroke-map-selected",
          kind !== "faint" &&
            kind !== "proposed" &&
            kind !== "selected" &&
            "stroke-foreground"
        )}
      />
    </svg>
  )
}
