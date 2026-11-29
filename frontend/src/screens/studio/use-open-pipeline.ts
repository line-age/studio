import { geometryBounds, unionBounds } from "@/data/derive"

import { useStudioData } from "./studio-data"
import { useStudio } from "./studio-store"

/**
 * Leads to a pipeline: the pipelines in the list, that one whole selected
 * and in view, open to its own claims. Used where a section's fact comes
 * from its pipeline.
 */
export function useOpenPipeline(): (pipelineId: string) => void {
  const { network } = useStudioData()
  const showPipelines = useStudio((s) => s.showPipelines)
  const selectPipeline = useStudio((s) => s.selectPipeline)
  const openPipelineClaims = useStudio((s) => s.openPipelineClaims)
  const requestFit = useStudio((s) => s.requestFit)
  return (pipelineId) => {
    const members = network.sections.filter((s) => s.pipelineId === pipelineId)
    showPipelines()
    openPipelineClaims(pipelineId)
    selectPipeline(
      pipelineId,
      members.map((s) => s.id)
    )
    requestFit(unionBounds(members.map((s) => geometryBounds(s.geometry))))
  }
}
