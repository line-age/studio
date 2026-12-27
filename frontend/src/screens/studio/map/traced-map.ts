import { useEffect, useMemo, useState } from "react"

import { useSectionDetail } from "@/data/detail-store"
import { loadScans, type MapScan } from "@/data/scans"
import type { Claim } from "@/data/schema"

import { useStudioData } from "../studio-data"
import { useStudio } from "../studio-store"
import type { TracedMap } from "./geometry-edit-session"

type Scans = ReadonlyMap<string, MapScan>

/** A section's own traced line: the claim, and the scans it cites. */
export interface TracedLine {
  claimId?: string
  /** The earliest first. */
  scans: Omit<TracedMap, "tiles">[]
}

export function tracedLine(claims: readonly Claim[]): TracedLine | null {
  const claim = claims.find((c) => c.attribute === "Geometry")
  if (!claim || claim.value === null) return null
  const cited = claim.citations
    .filter((c) => c.identifier && !c.inheritedFrom)
    .toSorted((a, b) => (a.asOf ?? "").localeCompare(b.asOf ?? ""))
  return {
    claimId: claim.id,
    scans: cited.map((c) => ({
      identifier: c.identifier ?? "",
      year: /^\d{4}/.exec(c.asOf ?? "")?.[0] ?? null,
    })),
  }
}

/** The earliest map a line cites that can be shown; null when none can. */
export function mapOf(
  line: TracedLine | null | undefined,
  scans: Scans
): TracedMap | null {
  for (const cited of line?.scans ?? []) {
    const tiles = scans.get(cited.identifier)
    if (tiles) return { ...cited, tiles }
  }
  return null
}

/**
 * The one section selected, when the map it was traced from can be shown:
 * its geometry can be edited. Null otherwise.
 */
export function useEditableSection(): string | null {
  const { sectionById } = useStudioData()
  const only = useStudio((s) => {
    const [id] = s.selection
    return s.selection.size === 1 ? id : null
  })
  const section = only === null ? null : sectionById.get(only)
  const { detail } = useSectionDetail(section)
  const [scans, setScans] = useState<Scans | null>(null)
  const line = useMemo(() => detail && tracedLine(detail.claims), [detail])
  // A line that cites no map has no scan to look for.
  const asked = Boolean(line?.scans.length)
  useEffect(() => {
    if (!asked) return
    let current = true
    void loadScans().then((read) => {
      if (current) setScans(read)
    })
    return () => {
      current = false
    }
  }, [asked])
  return useMemo(
    () => (scans && mapOf(line, scans) ? only : null),
    [line, scans, only]
  )
}
