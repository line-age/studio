import { BY_HAND_SOURCE } from "@/data/evidence"

import type { AgentAnswerRef, AgentStatement, AnswerLine } from "./answer"

export interface AnswerSource {
  number: number
  source: string
  claim: AgentAnswerRef
}

export interface AnswerSources {
  numbered: AnswerSource[]
  byHand: AgentAnswerRef[]
}

export const isByHand = (source: string) => source.startsWith(BY_HAND_SOURCE)

export function sourcesOf(
  drawn: readonly { statement: AgentStatement; lines: readonly AnswerLine[] }[]
): AnswerSources {
  const numbered = new Map<string, AnswerSource>()
  const byHand = new Map<string, AgentAnswerRef>()
  for (const { statement, lines } of drawn) {
    for (const at of lines.flatMap((l) => l.pieces.flatMap((p) => p.sources))) {
      const claim = statement.refs[at]
      if (!claim?.source || numbered.has(claim.source)) continue
      numbered.set(claim.source, {
        number: numbered.size + 1,
        source: claim.source,
        claim,
      })
    }
    for (const ref of statement.refs)
      if (ref.type === "claim" && ref.source && isByHand(ref.source))
        byHand.set(`${ref.feature_id}:${ref.attribute}`, ref)
  }
  return { numbered: [...numbered.values()], byHand: [...byHand.values()] }
}
