import type { MapMouseEvent } from "react-map-gl/mapbox"

import { useStudio } from "../studio-store"
import { holdsAddKey, mapClick } from "./click-selection"

/**
 * Select: what a click on the map does with no other mode on. A click selects
 * one section, marks it blue and opens it in Details in the right panel, open
 * or not (the owner, 2026-12-13: the section card is not used for now). With
 * Shift (or Cmd, Ctrl off a Mac) held it adds one, or takes a selected one off.
 * `onSection` is told of a click that a section answers to, before it does.
 */
export function useSelectClick(onSection: (event: MapMouseEvent) => void) {
  const selected = useStudio((s) => s.selection)
  const select = useStudio((s) => s.select)
  const selectSection = useStudio((s) => s.selectSection)
  const toggleSelected = useStudio((s) => s.toggleSelected)
  const focusSection = useStudio((s) => s.focusSection)
  const setClicked = useStudio((s) => s.setClicked)
  const setRightTab = useStudio((s) => s.setRightTab)

  return (event: MapMouseEvent, id: string | null) => {
    const action = mapClick({
      onSection: id !== null,
      addKey: holdsAddKey(event.originalEvent),
      empty: selected.size === 0,
    })
    if (action === "nothing") return
    if (action === "clear" || id === null) {
      select([])
      return
    }
    onSection(event)
    if (action === "select-one") {
      selectSection(id)
      setRightTab("details")
      setClicked({ kind: "section", id })
      return
    }
    toggleSelected([id])
    const now = useStudio.getState().selection
    // Of several, the one just added is the one opened on the right.
    if (now.size > 1 && now.has(id)) focusSection(id)
    setClicked(
      now.size === 1
        ? { kind: "section", id: [...now][0] }
        : now.size > 1
          ? { kind: "selection", opened: true }
          : null
    )
  }
}
