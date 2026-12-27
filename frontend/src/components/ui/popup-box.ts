/*
 * Every surface that opens over the screen is one box, defined once: menus,
 * selects, pickers, popovers and the hover card. It grows out of what opened
 * it (150 ms) and leaves faster than it came (100 ms). Under reduced motion it
 * only fades (`src/index.css`).
 */

/** How a pop-up comes and goes. */
export const popupMotion =
  "origin-(--transform-origin) ease-out data-[side=bottom]:slide-in-from-top-1 data-[side=inline-end]:slide-in-from-left-1 data-[side=inline-start]:slide-in-from-right-1 data-[side=left]:slide-in-from-right-1 data-[side=right]:slide-in-from-left-1 data-[side=top]:slide-in-from-bottom-1 data-open:animate-in data-open:duration-150 data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:duration-100 data-closed:fade-out-0 data-closed:zoom-out-95"

/** Its surface alone: for one the page places itself (the "@" list, the tour). */
export const popupSurface =
  "rounded-xl bg-popover text-popover-foreground shadow-float ring-1 ring-border-subtle outline-none"

/** Its surface, with that motion. */
export const popupBox = `${popupSurface} ${popupMotion}`
