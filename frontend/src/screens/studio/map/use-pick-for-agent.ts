import { useMemo } from "react"

import { useAttachedToQuestion, useSectionIdsOf } from "../add-to-agent"
import { useStudioData } from "../studio-data"
import { useStudio } from "../studio-store"

/**
 * Picking for the Agent: a click puts a section on the question or takes it
 * off; the selection stays as it was, whatever tool is in hand.
 */
export function usePickForAgent() {
  const { network, everySection } = useStudioData()
  const picking = useStudio((s) => s.agentPicking)
  const pickForAgent = useStudio((s) => s.pickForAgent)
  const onQuestion = useSectionIdsOf(useAttachedToQuestion())
  // While picking, the sections on the question wear the pointed halo, so a
  // person sees what a click has put on it.
  const pickedIds = useMemo(
    () => (picking ? onQuestion : []),
    [picking, onQuestion]
  )

  const pick = (id: string | null) => {
    if (!id) return
    const pipelineId = network.sections.find((s) => s.id === id)?.pipelineId
    if (pipelineId) {
      pickForAgent(id, {
        id: pipelineId,
        sectionIds: network.sections
          .filter((s) => s.pipelineId === pipelineId)
          .map((s) => s.id),
      })
      return
    }
    const row = everySection.find((r) => r.sections.some((s) => s.id === id))
    if (row)
      pickForAgent(id, {
        id: row.id,
        sectionIds: row.sections.map((s) => s.id),
      })
  }

  /** Ends picking; false when it was not on. */
  const end = () => {
    const s = useStudio.getState()
    if (!s.agentPicking) return false
    s.setAgentPicking(false)
    return true
  }

  return { on: picking, count: onQuestion.length, pickedIds, pick, end }
}
