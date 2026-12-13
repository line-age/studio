/**
 * What a click on the map does to the selection. A plain click selects one
 * section; with the add key held, a click adds a section or takes it off.
 */

const onMac = () =>
  typeof navigator !== "undefined" &&
  /mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent)

/** The add key as the person knows it: Cmd on a Mac, Ctrl elsewhere. */
export const addKeyName = (mac = onMac()) => (mac ? "Cmd" : "Ctrl")

/**
 * Whether the add key is held: Shift, as the redesign's click table has it,
 * or Cmd (Ctrl off a Mac). On a Mac Ctrl is not it: Ctrl and click is a
 * right click there.
 */
export const holdsAddKey = (
  event: { metaKey: boolean; ctrlKey: boolean; shiftKey?: boolean },
  mac = onMac()
) => event.shiftKey === true || (mac ? event.metaKey : event.ctrlKey)

type MapClick = "select-one" | "toggle" | "step-back" | "nothing"

export function mapClick(click: {
  /** The click landed on a section. */
  onSection: boolean
  addKey: boolean
  /** Nothing is selected yet. */
  empty: boolean
}): MapClick {
  if (!click.onSection) {
    // A miss with the key held must not cost the selection being built.
    return click.addKey ? "nothing" : "step-back"
  }
  // The first of a set opens like any single selection.
  return click.addKey && !click.empty ? "toggle" : "select-one"
}

type MapRightClick = "select-then-menu" | "menu"

/**
 * What a right click on the map does. On a line not in the selection it
 * selects that line alone first, as a right click does in a file list, so
 * the menu acts on what was pointed at; the tour tells a person to do just
 * this. On a selected line or on empty map the menu acts on the selection.
 */
export function mapRightClick(click: {
  /** The right click landed on a section. */
  onSection: boolean
  /** That section is already selected. */
  selected: boolean
}): MapRightClick {
  return click.onSection && !click.selected ? "select-then-menu" : "menu"
}
