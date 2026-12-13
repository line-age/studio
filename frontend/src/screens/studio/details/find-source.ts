import { NO_PIPELINE_ID } from "@/data/derive"
import { findSourceWords } from "@/data/question"
import type { Pipeline, Section } from "@/data/schema"

import { useAskAgent } from "../add-to-agent"

/** The thing a fact belongs to, as Details shows it. */
type FactOwner =
  | { kind: "section"; section: Pick<Section, "id" | "code" | "pipelineId"> }
  | { kind: "pipeline"; pipeline: Pick<Pipeline, "id" | "code"> }

/**
 * "Find a source" on a fact's row: opens the Agent with the section (or the
 * pipeline) and the fact attached, and the question written in its box. It
 * sends nothing and spends nothing: the person sends it, and the Agent's
 * search card then waits for Search. The one way Details asks for a source.
 */
export function useFindSource(): (owner: FactOwner, attribute: string) => void {
  const ask = useAskAgent()
  return (owner, attribute) => {
    if (owner.kind === "section") {
      const { section } = owner
      ask(
        [
          {
            pipelineId: section.pipelineId ?? NO_PIPELINE_ID,
            sectionIds: [section.id],
          },
        ],
        {
          refs: [
            { kind: "claim", owner: "section", ownerId: section.id, attribute },
          ],
          words: findSourceWords(attribute, section.code),
        }
      )
      return
    }
    const { pipeline } = owner
    ask([{ pipelineId: pipeline.id, sectionIds: "all" }], {
      refs: [
        { kind: "claim", owner: "pipeline", ownerId: pipeline.id, attribute },
      ],
      words: findSourceWords(attribute, pipeline.code),
    })
  }
}
