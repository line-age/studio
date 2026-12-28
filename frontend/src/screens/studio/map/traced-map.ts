import type { Claim } from "@/data/schema"

import { useStudioData } from "../studio-data"
import { useStudio } from "../studio-store"

/** The maps a section's own traced line cites, the earliest first. */
export function citedMaps(claims: readonly Claim[]): string[] {
  const claim = claims.find((c) => c.attribute === "Geometry")
  return (claim?.citations ?? [])
    .filter((c) => !c.inheritedFrom)
    .toSorted((a, b) => (a.asOf ?? "").localeCompare(b.asOf ?? ""))
    .map((c) => c.identifier ?? c.source)
}

/**
 * The one section selected: its geometry can be edited. Null when none or
 * several are, or when store gave no claim for its line, which a save needs.
 */
export function useEditableSection(): string | null {
  const { sectionById, source } = useStudioData()
  const only = useStudio((s) => {
    const [id] = s.selection
    return s.selection.size === 1 ? id : null
  })
  const section = only === null ? undefined : sectionById.get(only)
  return section && (source === "fixture" || section.lineClaimId)
    ? section.id
    : null
}
