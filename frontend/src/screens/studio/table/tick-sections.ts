import { useStudio } from "../studio-store"

/**
 * Ticks sections in the table, or takes them off when all are ticked. The
 * right panel reads what is ticked: it opens on the first tick, then follows,
 * and stays shut once a person closes it.
 */
export function tickSections(sectionIds: readonly string[]) {
  const starts = useStudio.getState().selection.size === 0
  useStudio.getState().toggleSelected(sectionIds)
  const { selection, setClicked, setRightTab } = useStudio.getState()
  const [first] = selection
  if (starts) setRightTab("details")
  setClicked(
    selection.size === 0
      ? null
      : selection.size === 1
        ? { kind: "section", id: first, opened: starts }
        : { kind: "selection", opened: starts }
  )
}
