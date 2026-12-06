import { expect, it } from "vitest"

/*
 * Every part in src/components/ (ours, shadcn's and the icons) has stories
 * beside it: the page a person looks at beside Figma's library, with its
 * axe check and approved screenshot (frontend AGENTS.md, "A new component
 * comes with its tests"). Plan 2026-12-06-005 phase 1 empties NOT_YET; a
 * part added later comes with its stories, or this fails.
 */

const parts = Object.keys(
  import.meta.glob([
    "../components/**/*.tsx",
    "!**/*.stories.tsx",
    "!**/*.test.tsx",
  ])
).map((path) => path.replace("../components/", ""))

const storied = new Set(
  Object.keys(import.meta.glob("../components/**/*.stories.tsx")).map((path) =>
    path.replace("../components/", "").replace(".stories.tsx", ".tsx")
  )
)

/** Parts that had no stories when this test was written, 2026-12-06. */
const NOT_YET = new Set([
  "attachment.tsx",
  "bubble.tsx",
  "check-mark.tsx",
  "date-range-picker.tsx",
  "error-boundary.tsx",
  "filter-chip.tsx",
  "group-label.tsx",
  "hint.tsx",
  "icons/icon.tsx",
  "layer-row.tsx",
  "list-cell.tsx",
  "list-group-header.tsx",
  "list-header.tsx",
  "load-bar.tsx",
  "map-control.tsx",
  "marker.tsx",
  "note.tsx",
  "panel-footer.tsx",
  "panel-header.tsx",
  "pin.tsx",
  "pipeline-row.tsx",
  "proposal-card.tsx",
  "proposal-link.tsx",
  "rail-item.tsx",
  "resize-handle.tsx",
  "status-badge.tsx",
  "status-bar.tsx",
  "status-label.tsx",
  "status-share-bar.tsx",
  "tool-palette.tsx",
  "topbar-button.tsx",
  "tree-item.tsx",
  "ui/badge.tsx",
  "ui/breadcrumb.tsx",
  "ui/calendar.tsx",
  "ui/checkbox.tsx",
  "ui/collapsible.tsx",
  "ui/combobox.tsx",
  "ui/context-menu.tsx",
  "ui/dialog.tsx",
  "ui/dropdown-menu.tsx",
  "ui/hover-card.tsx",
  "ui/input-group.tsx",
  "ui/input.tsx",
  "ui/kbd.tsx",
  "ui/popover.tsx",
  "ui/radio-group.tsx",
  "ui/select.tsx",
  "ui/separator.tsx",
  "ui/skeleton.tsx",
  "ui/sonner.tsx",
  "ui/switch.tsx",
  "ui/textarea.tsx",
  "ui/toggle-group.tsx",
  "ui/toggle.tsx",
  "ui/tooltip.tsx",
  "ui/trace.tsx",
  "warning-mark.tsx",
  "year-picker.tsx",
])

it("gives every part in src/components stories, but those not yet done", () => {
  const missing = parts.filter(
    (part) => !storied.has(part) && !NOT_YET.has(part)
  )
  expect(missing).toEqual([])
})

it("takes a part off NOT_YET once it has stories", () => {
  const done = [...NOT_YET].filter((part) => storied.has(part))
  expect(done).toEqual([])
})

it("lists only parts that exist", () => {
  const gone = [...NOT_YET].filter((part) => !parts.includes(part))
  expect(gone).toEqual([])
})
