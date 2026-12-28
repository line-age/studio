import { geometryBounds, unionBounds } from "@/data/derive"

import { useStudioData } from "./studio-data"
import { useStudio } from "./studio-store"

/**
 * Leads to a pipeline: the pipelines in the list, that one whole selected
 * and in view; the right panel shows its own claims on top. Used where a
 * section's fact comes from its pipeline. False when an open geometry edit
 * refused it, and nothing was done.
 */
export function useOpenPipeline(): (pipelineId: string) => boolean {
  const { network } = useStudioData()
  const showPipelines = useStudio((s) => s.showPipelines)
  const selectPipeline = useStudio((s) => s.selectPipeline)
  const requestFit = useStudio((s) => s.requestFit)
  return (pipelineId) => {
    const members = network.sections.filter((s) => s.pipelineId === pipelineId)
    const selected = selectPipeline(
      pipelineId,
      members.map((s) => s.id)
    )
    if (!selected) return false
    showPipelines()
    requestFit(unionBounds(members.map((s) => geometryBounds(s.geometry))))
    return true
  }
}
