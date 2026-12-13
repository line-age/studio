/*
 * The map draws on a canvas, which cannot read CSS variables by itself. This
 * reads the tokens once so the map style never holds a raw colour. The
 * redesign file has no map variables of its own yet (MapLine, `14:1385`):
 * a section is drawn in the body text colour, the rest of the network in
 * the off colour, a proposal in the proposed purple and the selection in
 * the accent blue, so those are the tokens read here.
 */
interface MapColors {
  /** A section, in a pipeline or in none: MapLine "In a pipeline". */
  line: string
  /** The rest of the network while one set is chosen: MapLine "Faint". */
  faint: string
  /** Waits for a person: MapLine "Proposed". */
  proposed: string
  /** Selected, and the pale halo of a line pointed at. */
  selected: string
  /** A section Pick on the map will take out of its pipeline. */
  removed: string
  /** The white edge round a line's name (Figma LineLabel). */
  halo: string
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
    selected: token("--map-selected"),
    removed: token("--map-removed"),
    halo: token("--background"),
  }
}
