import { BY_COLOUR_VALUE, TOKEN_OF, type LineColour } from "../chat-colours"

/*
 * The map draws on a canvas, which cannot read CSS variables by itself. This
 * reads the tokens once so the map style never holds a raw colour. The
 * redesign file has no map variables of its own yet (MapLine, `14:1385`):
 * a section is drawn in the body text colour, the rest of the network in
 * the off colour, a proposal in the proposed purple and the selection in
 * the accent blue, so those are the tokens read here.
 */
export interface MapColors {
  /** A section, in a pipeline or in none: MapLine "In a pipeline". */
  line: string
  /** The rest of the network while one set is chosen: MapLine "Faint". */
  faint: string
  /** Waits for a person: MapLine "Proposed". */
  proposed: string
  /** A line as it was before the edit that is open. */
  before: string
  /** Selected, and the pale halo of a line pointed at. */
  selected: string
  /** The white edge round a line's name (Figma LineLabel). */
  halo: string
  /** The chat's colours (KTD9): the chart colours, a set's colours, Unknown's and a grey. */
  series: Record<LineColour, string>
}

export function readMapColors(
  element: Element = document.documentElement
): MapColors {
  const style = getComputedStyle(element)
  const token = (name: string) => style.getPropertyValue(name).trim()
  return {
    line: token("--foreground"),
    faint: token("--off-foreground"),
    proposed: token("--state-proposed"),
    before: token("--muted-foreground"),
    selected: token("--map-selected"),
    halo: token("--background"),
    series: {
      "chart-1": token(TOKEN_OF["chart-1"]),
      "chart-2": token(TOKEN_OF["chart-2"]),
      "chart-3": token(TOKEN_OF["chart-3"]),
      "chart-4": token(TOKEN_OF["chart-4"]),
      "chart-5": token(TOKEN_OF["chart-5"]),
      unknown: token(TOKEN_OF["unknown"]),
      muted: token(TOKEN_OF["muted"]),
      red: token(TOKEN_OF["red"]),
      green: token(TOKEN_OF["green"]),
      orange: token(TOKEN_OF["orange"]),
      purple: token(TOKEN_OF["purple"]),
      yellow: token(TOKEN_OF["yellow"]),
      ...BY_COLOUR_VALUE,
    },
  }
}
