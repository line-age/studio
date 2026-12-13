import { usePipelineOnTheMap } from "../map/pipeline-style"
import { OnTheMap } from "./on-the-map"

/** One pipeline's "On the map" rows, kept in this browser per network. */
export function PipelineOnTheMap({ pipelineId }: { pipelineId: string }) {
  return <OnTheMap {...usePipelineOnTheMap(pipelineId)} />
}
