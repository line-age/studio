import { useState } from "react"

import {
  geometryBounds,
  plural,
  sectionLabel,
  type ListedSection,
} from "@/data/derive"

import { useStudio } from "../studio-store"
import { GroupHead } from "./group-head"

const FIRST = 3
const MORE = 50

/**
 * The sections an edit reaches, by name, under the attributes they are
 * edited in (Figma SelectedSections, `690:7844`). A press on a name goes to
 * it on the map and leaves the selection as it is.
 */
export function SelectedSections({
  sections,
}: {
  /** The sections selected, in the network's order. */
  sections: readonly ListedSection[]
}) {
  const requestFit = useStudio((s) => s.requestFit)
  const [shown, setShown] = useState(FIRST)
  const next = Math.min(sections.length - shown, MORE)
  return (
    <GroupHead title={`All ${plural(sections.length, "section")}`}>
      <ul className="flex flex-col gap-1">
        {sections.slice(0, shown).map((section) => (
          <li key={section.id} className="flex">
            <button
              type="button"
              aria-label={`Zoom to ${sectionLabel(section)}`}
              onClick={() => requestFit(geometryBounds(section.geometry), true)}
              className="min-w-0 truncate rounded-sm text-left type-label text-foreground outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            >
              {sectionLabel(section)}
            </button>
          </li>
        ))}
      </ul>
      {next > 0 && (
        <button
          type="button"
          onClick={() => setShown(shown + MORE)}
          className="self-start rounded-sm type-label text-link outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
        >
          {`Show ${next} more`}
        </button>
      )}
    </GroupHead>
  )
}
