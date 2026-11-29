import { Button } from "@/components/ui/button"
import { DialogFooter } from "@/components/ui/dialog"
import { editableAttributes, geometryBounds } from "@/data/derive"
import { dataSource } from "@/data/load-network"
import type { Section } from "@/data/schema"
import { writableOnStore } from "@/data/store/write-edits"

import { useStudio } from "../studio-store"

/** Whether the Edit sections window can change this fact of the section. */
export function editableHere(section: Section, attribute: string): boolean {
  return (
    editableAttributes([section]).includes(attribute) &&
    (dataSource() !== "store" || writableOnStore(attribute))
  )
}

/**
 * Edit (the section's Edit window, only for a fact it can change), Show on
 * map (focuses the section and fits it, then closes) and Done. A source's
 * own link sits with that source, in its card.
 */
export function CitationFooter({
  section,
  attribute,
}: {
  section: Section
  /** The fact the window shows; null for the Pipeline row. */
  attribute: string | null
}) {
  const focusSection = useStudio((s) => s.focusSection)
  const requestFit = useStudio((s) => s.requestFit)
  const closeCitation = useStudio((s) => s.closeCitation)
  const edit = useStudio((s) => s.edit)

  return (
    <DialogFooter className="m-0 min-w-0 px-4 py-3">
      {attribute !== null && editableHere(section, attribute) && (
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            closeCitation()
            edit({ kind: "edit-sections", sectionIds: [section.id] })
          }}
        >
          Edit
        </Button>
      )}
      <Button
        variant="outline"
        size="sm"
        onClick={() => {
          focusSection(section.id)
          requestFit(geometryBounds(section.geometry), true)
          closeCitation()
        }}
      >
        Show on map
      </Button>
      <Button size="sm" onClick={closeCitation}>
        Done
      </Button>
    </DialogFooter>
  )
}
