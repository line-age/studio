import type { MouseEvent } from "react"

/*
 * One size system for every control floating on the map: the tiles at the
 * left, the map key, the zoom control and the tool bar (the owner,
 * 2026-12-13). Every button is 30 square (Figma's tool, tile and zoom
 * buttons all are, screen `10:798`) with an 18 icon (the zoom control's,
 * the one standalone control on that screen); every surface has radius 8, a
 * border and the map control shadow. Separate controls stand 6 apart.
 */

/** The box a control or a group of them sits in. */
export const MAP_SURFACE = "rounded-lg border bg-background shadow-map-control"

/**
 * A 30 square button with its 18 icon. `!`: the class merger does not know
 * `size-7.5` is a size, so the button's own 24 would stay beside it and win.
 */
export const MAP_BUTTON = "size-7.5! rounded-lg [&_svg]:size-4.5!"

/**
 * How something that opens on the map arrives: out of the tile that opened it
 * (add the origin: `origin-top-right`), or down from the top edge (a bar).
 */
export const MAP_ARRIVE =
  "animate-in duration-150 ease-out fade-in-0 zoom-in-95"
export const MAP_BAR_ARRIVE =
  "animate-in duration-150 ease-out fade-in-0 slide-in-from-top-2"

/** The gap between separate controls, and between the tiles and what opens beside them. */
export const MAP_GAP = "gap-1.5"

/**
 * A map control pressed with the mouse gives its focus back. Left on the
 * button, the next key (Esc or Enter while measuring, V or L for a tool)
 * makes the browser count it as keyboard focus and draw the ring around a
 * control the person clicked. A press from the keyboard (`detail` 0) keeps
 * the focus where the person put it.
 */
export function releaseAfterPointer(event: MouseEvent<HTMLElement>) {
  if (event.detail > 0) event.currentTarget.blur()
}
