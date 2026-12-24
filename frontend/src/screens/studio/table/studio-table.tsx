import { useEffect } from "react"

import { useStudio } from "../studio-store"
import { SectionTable } from "./section-table"
import { WaitingTable } from "./waiting-table"

/**
 * The table under the map: one row per section, or, while "Waiting for
 * review" is on, one row per claim waiting (plan 2026-12-18-001, R8a).
 */
export function StudioTable({ onClose }: { onClose: () => void }) {
  const waiting = useStudio((s) => s.needsDecisionOnly)
  const pointAtMany = useStudio((s) => s.pointAtMany)
  useEffect(() => () => pointAtMany(null), [waiting, pointAtMany])
  return waiting ? (
    <WaitingTable onClose={onClose} />
  ) : (
    <SectionTable onClose={onClose} />
  )
}
